from flask import Blueprint, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
import random
from datetime import datetime
from models import User, EmailVerification
from extensions import db
from services.email_service import send_verification_email

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/smtp-status', methods=['GET'])
def smtp_status():
    import os
    smtp_server = os.environ.get('SMTP_SERVER') or os.environ.get('smtp_server')
    smtp_port = os.environ.get('SMTP_PORT') or os.environ.get('smtp_port')
    smtp_user = os.environ.get('SMTP_USER') or os.environ.get('smtp_user')
    smtp_password = os.environ.get('SMTP_PASSWORD') or os.environ.get('smtp_password')
    
    info = {
        "SMTP_SERVER_RAW": smtp_server,
        "SMTP_PORT_RAW": smtp_port,
        "SMTP_USER_RAW": smtp_user,
        "SMTP_PASSWORD_EXISTS": bool(smtp_password),
        "SMTP_PASSWORD_LEN": len(smtp_password) if smtp_password else 0,
        "all_env_keys": [k for k in os.environ.keys() if "KEY" not in k and "PASS" not in k and "SECRET" not in k]
    }
    return jsonify(info)

@auth_bp.route('/register-send-code', methods=['POST'])
def register_send_code():
    data = request.get_json() or {}
    email = data.get('email')
    
    if not email or '@' not in email:
        return jsonify({"msg": "Invalid email address"}), 400
        
    if User.query.filter_by(email=email).first():
        return jsonify({"msg": "Email already registered"}), 400
        
    code = f"{random.randint(100000, 999999)}"
    
    try:
        verify_record = EmailVerification.query.filter_by(email=email).first()
    except Exception:
        db.session.rollback()
        db.create_all()
        verify_record = EmailVerification.query.filter_by(email=email).first()

    if not verify_record:
        verify_record = EmailVerification(email=email, code=code, verified=False)
        db.session.add(verify_record)
    else:
        verify_record.code = code
        verify_record.verified = False
        verify_record.created_at = datetime.utcnow()
        
    db.session.commit()
    
    success, reason = send_verification_email(email, email, code)
    if not success:
        # Fall back to simulated verification code for ANY email sending error to avoid blocking the user
        warning_msg = f"Simulated verification code sent! (SMTP details failed or network unconfigured: {reason})"
        return jsonify({
            "msg": warning_msg,
            "simulated": True,
            "code": code
        }), 200
        
    return jsonify({"msg": "Verification code sent to your email!"}), 200

@auth_bp.route('/register-verify-code', methods=['POST'])
def register_verify_code():
    data = request.get_json() or {}
    email = data.get('email')
    code = data.get('code')
    
    if not email or not code:
        return jsonify({"msg": "Email and Code are required"}), 400
        
    try:
        verify_record = EmailVerification.query.filter_by(email=email).first()
    except Exception:
        db.session.rollback()
        db.create_all()
        verify_record = EmailVerification.query.filter_by(email=email).first()

    if not verify_record or verify_record.code != code:
        return jsonify({"msg": "Incorrect verification code!"}), 400
        
    verify_record.verified = True
    db.session.commit()
    return jsonify({"msg": "Email verified successfully!"}), 200

@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')
    name = data.get('name', '')
    
    if not email or not password:
        return jsonify({"msg": "Email and password are required"}), 400
        
    if User.query.filter_by(email=email).first():
        return jsonify({"msg": "Email already registered"}), 400
        
    try:
        verify_record = EmailVerification.query.filter_by(email=email).first()
    except Exception:
        db.session.rollback()
        db.create_all()
        verify_record = EmailVerification.query.filter_by(email=email).first()

    if not verify_record or not verify_record.verified:
        return jsonify({"msg": "Email address not verified! Please request a confirmation code first."}), 400
        
    user = User(
        email=email,
        password_hash=generate_password_hash(password),
        name=name,
        report_email=email,
        report_email_verified=True,
        monthly_report_enabled=True # Turn on reports by default as email is already verified!
    )
    db.session.add(user)
    # Clean up the verification record
    db.session.delete(verify_record)
    db.session.commit()
    
    # Cast user.id to string for JWT compliance
    token = create_access_token(identity=str(user.id))
    return jsonify({
        "token": token, 
        "user": {
            "email": user.email, 
            "name": user.name,
            "currency": user.base_currency,
            "avatar": user.avatar
        }
    }), 201

@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')
    
    if not email or not password:
        return jsonify({"msg": "Email and password are required"}), 400
        
    user = User.query.filter_by(email=email).first()
    
    if user and check_password_hash(user.password_hash, password):
        # Cast user.id to string for JWT compliance
        token = create_access_token(identity=str(user.id))
        return jsonify({
            "token": token, 
            "user": {
                "email": user.email, 
                "name": user.name,
                "currency": user.base_currency,
                "avatar": user.avatar
            }
        }), 200
        
    return jsonify({"msg": "Invalid credentials"}), 401

@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def me():
    user_id = get_jwt_identity()
    user = User.query.get(int(user_id))
    return jsonify({
        "email": user.email, 
        "name": user.name,
        "currency": user.base_currency,
        "avatar": user.avatar
    }), 200