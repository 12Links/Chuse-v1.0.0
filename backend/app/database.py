from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from sqlalchemy import create_engine
import os
import tempfile
from urllib.parse import quote_plus
from dotenv import load_dotenv

# Load environment
load_dotenv()

# Database URL setup (Supports direct Supabase PostgreSQL connection string or individual env vars)
DATABASE_URL = os.getenv("DATABASE_URL")
IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
_tmp_db_path = os.path.join(tempfile.gettempdir(), "chuse_local.db").replace("\\", "/")
FALLBACK_SQLITE_URL = f"sqlite:///{_tmp_db_path}" if IS_VERCEL else "sqlite:///./chuse_local.db"

if not DATABASE_URL:
    DB_USER = quote_plus(os.getenv("DB_USER", "postgres"))
    DB_PASS = os.getenv("DB_PASS", "")
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = os.getenv("DB_PORT", "5432")
    DB_NAME = quote_plus(os.getenv("DB_NAME", "postgres"))
    if DB_PASS:
        DATABASE_URL = f"postgresql://{DB_USER}:{quote_plus(DB_PASS)}@{DB_HOST}:{DB_PORT}/{DB_NAME}"
    else:
        # SQLite fallback (/tmp on Vercel read-only filesystem, local file in dev)
        DATABASE_URL = FALLBACK_SQLITE_URL

# Create engine with appropriate pooling; safely fall back to SQLite if DB driver is unavailable
try:
    connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
    engine = create_engine(
        DATABASE_URL,
        echo=False,
        connect_args=connect_args,
        **({"pool_size": 5, "max_overflow": 10} if not DATABASE_URL.startswith("sqlite") else {})
    )
except Exception as exc:
    # Avoid logging raw exception strings that may contain database credentials
    print(f"[Database] Falling back to SQLite ({type(exc).__name__})")
    DATABASE_URL = FALLBACK_SQLITE_URL
    engine = create_engine(
        DATABASE_URL,
        echo=False,
        connect_args={"check_same_thread": False}
    )

# Create session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base for ORM models
Base = declarative_base()


def get_db():
    """Dependency for getting database session"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
