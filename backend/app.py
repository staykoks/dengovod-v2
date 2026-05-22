from flask import Flask, jsonify
from flask_cors import CORS
import os
from dotenv import load_dotenv

# Load env file from workspace root or backend folder if they exist
root_env = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '.env'))
if os.path.exists(root_env):
    load_dotenv(root_env)

backend_env = os.path.abspath(os.path.join(os.path.dirname(__file__), '.env'))
if os.path.exists(backend_env):
    load_dotenv(backend_env)

load_dotenv()

from config import Config
from extensions import db, migrate, jwt
from routes.auth import auth_bp
from routes.transactions import trans_bp
from routes.analytics import analytics_bp
from routes.categories import cat_bp
from routes.budgets import budget_bp
from routes.currencies import currency_bp
from routes.settings import settings_bp
from routes.adminer import adminer_bp
import os
import traceback

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # Ensure upload folder exists
    upload_folder = os.path.join(app.root_path, 'static', 'uploads')
    if not os.path.exists(upload_folder):
        os.makedirs(upload_folder)

    # Initialize Extensions
    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    CORS(app)

    with app.app_context():
         import models
         db.create_all()

         # Seed default global/system categories if none exist
         try:
             system_cats_count = models.Category.query.filter(models.Category.user_id == None).count()
             if system_cats_count == 0:
                 default_categories = [
                     # Expenses
                     {"name": "Продукты", "type": "expense", "color": "#10b981"},
                     {"name": "Транспорт", "type": "expense", "color": "#3b82f6"},
                     {"name": "ЖКХ и аренда", "type": "expense", "color": "#f59e0b"},
                     {"name": "Кафе и рестораны", "type": "expense", "color": "#ef4444"},
                     {"name": "Развлечения и спорт", "type": "expense", "color": "#8b5cf6"},
                     {"name": "Здоровье и аптеки", "type": "expense", "color": "#ec4899"},
                     {"name": "Покупки и одежда", "type": "expense", "color": "#f43f5e"},
                     {"name": "Образование", "type": "expense", "color": "#06b6d4"},
                     {"name": "Другое", "type": "expense", "color": "#6b7280"},
                     # Incomes
                     {"name": "Зарплата", "type": "income", "color": "#10b981"},
                     {"name": "Подработка", "type": "income", "color": "#06b6d4"},
                     {"name": "Подарки", "type": "income", "color": "#ec4899"},
                     {"name": "Инвестиции", "type": "income", "color": "#f59e0b"},
                     {"name": "Другие доходы", "type": "income", "color": "#14b8a6"},
                 ]
                 for cat_data in default_categories:
                     cat = models.Category(
                         name=cat_data["name"],
                         type=cat_data["type"],
                         color=cat_data["color"],
                         icon="Circle",
                         user_id=None
                     )
                     db.session.add(cat)
                 db.session.commit()
                 app.logger.info("Default system categories seeded successfully!")
         except Exception as e_seed_cats:
             app.logger.error(f"Seeding default categories failed: {e_seed_cats}")
         
         # Check exists columns using SQLAlchemy Inspector to avoid transaction poisoning
         try:
             from sqlalchemy import inspect, text
             inspector = inspect(db.engine)
             existing_tables = inspector.get_table_names()
             
             # Determine the actual table name (usually 'user', but might be 'users' if custom)
             table_name = 'user' if 'user' in existing_tables else ('users' if 'users' in existing_tables else None)
             
             if table_name:
                 columns = [c['name'] for c in inspector.get_columns(table_name)]
                 
                 for col, col_type in [
                     ("report_email", "VARCHAR(120)"),
                     ("report_email_verified", "BOOLEAN DEFAULT FALSE"),
                     ("monthly_report_enabled", "BOOLEAN DEFAULT FALSE"),
                     ("report_verification_code", "VARCHAR(10)"),
                     ("report_verification_sent_at", "TIMESTAMP")
                 ]:
                     if col not in columns:
                         # Run in its own connection with auto-rollback on failure
                         with db.engine.connect() as conn:
                             try:
                                 # We quote "user" because 'user' is a reserved keyword in PostgreSQL
                                 conn.execute(text(f"ALTER TABLE \"{table_name}\" ADD COLUMN {col} {col_type}"))
                                 conn.commit()
                             except Exception as e_alter:
                                 try:
                                     conn.rollback()
                                 except:
                                     pass
                                 # Fallback to unquoted if needed
                                 try:
                                     with db.engine.connect() as conn_fb:
                                         conn_fb.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col} {col_type}"))
                                         conn_fb.commit()
                                 except Exception as e_fb:
                                     pass
         except Exception as e_inspect:
             app.logger.error(f"Robust schema sync helper failed: {e_inspect}")

    # Register Blueprints
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(trans_bp, url_prefix='/api/transactions')
    app.register_blueprint(analytics_bp, url_prefix='/api/analytics')
    app.register_blueprint(cat_bp, url_prefix='/api/categories')
    app.register_blueprint(budget_bp, url_prefix='/api/budgets')
    app.register_blueprint(currency_bp, url_prefix='/api/currencies')
    app.register_blueprint(settings_bp, url_prefix='/api/settings')
    app.register_blueprint(adminer_bp, url_prefix='/api/adminer')

    # Global Error Handler for debugging 500s
    @app.errorhandler(Exception)
    def handle_exception(e):
        app.logger.error(f"Server Error: {e}")
        app.logger.error(traceback.format_exc())
        return jsonify({
            "msg": "Internal Server Error",
            "error": str(e)
        }), 500

    # Start Scheduler
    try:
        from services.email_service import send_financial_report_email
        import threading
        import time

        def run_report_scheduler():
            # Wait for app boot
            time.sleep(10)
            while True:
                with app.app_context():
                    try:
                        from models import User
                        from datetime import datetime
                        now = datetime.now()
                        if now.day == 1 and now.hour == 8:
                            users = User.query.filter_by(monthly_report_enabled=True, report_email_verified=True).all()
                            for u in users:
                                try:
                                    send_financial_report_email(u.id)
                                except Exception as e_send:
                                    app.logger.error(f"Failed to send scheduled report to user {u.id}: {e_send}")
                    except Exception as ex:
                        app.logger.error(f"Error in scheduler check: {ex}")
                time.sleep(3600) # Check once an hour

        th = threading.Thread(target=run_report_scheduler, daemon=True)
        th.start()
    except Exception as e:
        app.logger.error(f"Failed to start scheduler daemon: {e}")

    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=5000)