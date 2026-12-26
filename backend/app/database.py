import logging
from urllib.parse import urlparse

from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import BASE_DIR, get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class Base(DeclarativeBase):
    pass


def _build_engine():
    db_url = settings.DATABASE_URL
    if db_url.startswith("mysql"):
        try:
            engine = create_engine(
                db_url,
                pool_pre_ping=True,
                pool_recycle=1800,
                connect_args={"connect_timeout": 4},
            )
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to MySQL database successfully.")
            return engine, "mysql"
        except Exception as exc:
            if not settings.USE_SQLITE_FALLBACK:
                raise
            parsed = urlparse(db_url)
            logger.warning(
                "Could not connect to MySQL (%s:%s/%s): %s. "
                "Falling back to local SQLite database for development.",
                parsed.hostname,
                parsed.port,
                parsed.path.lstrip("/"),
                exc,
            )

    sqlite_path = BASE_DIR / "medvision_ai.db"
    sqlite_url = f"sqlite:///{sqlite_path.as_posix()}"
    engine = create_engine(
        sqlite_url,
        connect_args={"check_same_thread": False},
    )
    return engine, "sqlite"


engine, DB_BACKEND = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_system_settings(db: Session):
    from app.models import SystemSetting

    cfg = db.query(SystemSetting).filter(SystemSetting.id == 1).first()
    if cfg is None:
        cfg = SystemSetting(id=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def init_db():
    from app import models  # noqa: F401
    from app.auth import hash_password

    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        get_system_settings(db)

        admin_email = "admin@medvision.ai"
        if not db.query(models.User).filter(models.User.email == admin_email).first():
            db.add(
                models.User(
                    email=admin_email,
                    full_name="Dr. Elena Vance",
                    role="admin",
                    department="Medical Informatics & Admin",
                    is_active=True,
                    hashed_password=hash_password("Admin@12345"),
                )
            )

        doc_email = "doctor@medvision.ai"
        if not db.query(models.User).filter(models.User.email == doc_email).first():
            db.add(
                models.User(
                    email=doc_email,
                    full_name="Dr. Arjun Mehta",
                    role="radiologist",
                    department="Thoracic & Neuro Radiology",
                    is_active=True,
                    hashed_password=hash_password("Doctor@12345"),
                )
            )

        db.commit()
    finally:
        db.close()
