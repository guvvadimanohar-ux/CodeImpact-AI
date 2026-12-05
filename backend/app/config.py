import json
import os

from dotenv import load_dotenv

load_dotenv()

ORIGINS = json.loads(os.getenv("ALLOWED_ORIGINS", '["http://localhost:5173","http://127.0.0.1:5173"]'))
MAX_UPLOAD = int(os.getenv("MAX_UPLOAD_MB", "10")) * 1024**2
MAX_UNCOMPRESSED = int(os.getenv("MAX_UNCOMPRESSED_MB", "30")) * 1024**2
MAX_FILES = int(os.getenv("MAX_PYTHON_FILES", "500"))
MAX_REPOSITORIES = int(os.getenv("MAX_REPOSITORIES", "10"))
REPOSITORY_TTL = int(os.getenv("REPOSITORY_TTL_SECONDS", "3600"))
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
AUTH_DB_PATH = os.getenv("AUTH_DB_PATH", "data/auth.sqlite3")
AUTH_SESSION_SECONDS = int(os.getenv("AUTH_SESSION_SECONDS", "28800"))
