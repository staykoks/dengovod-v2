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

class Config:
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL', 'sqlite:///finance.db')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'dev-secret')
