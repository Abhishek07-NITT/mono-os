import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

default_sqlite = "sqlite:////tmp/mono.db" if os.environ.get("VERCEL") else "sqlite:///./mono.db"
raw_url = (
    os.environ.get("DATABASE_URL")
    or os.environ.get("POSTGRES_URL")
    or default_sqlite
).strip()

# Normalize Postgres URLs to use psycopg v3 driver cleanly on Vercel/Neon
if raw_url.startswith("postgres://"):
    raw_url = raw_url.replace("postgres://", "postgresql+psycopg://", 1)
elif raw_url.startswith("postgresql://"):
    raw_url = raw_url.replace("postgresql://", "postgresql+psycopg://", 1)

IS_SQLITE = raw_url.startswith("sqlite:")

if IS_SQLITE:
    engine = create_engine(raw_url, connect_args={"check_same_thread": False})
else:
    engine = create_engine(raw_url, pool_pre_ping=True, pool_recycle=300)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
