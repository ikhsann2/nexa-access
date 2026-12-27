from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

engine = create_engine(get_settings().database_url, pool_pre_ping=True, pool_size=10, max_overflow=20)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as db:
        yield db


# Pesan real-time hanya dikirim setelah transaksi benar-benar tersimpan.
@event.listens_for(Session, "after_commit")
def _flush_outbox(session):
    for fn in session.info.pop("outbox", []):
        fn()


@event.listens_for(Session, "after_rollback")
def _drop_outbox(session):
    session.info.pop("outbox", None)


def after_commit(db: Session, fn) -> None:
    db.info.setdefault("outbox", []).append(fn)
