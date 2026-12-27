import hashlib
import hmac
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from cryptography.fernet import Fernet
from sqlalchemy import Text
from sqlalchemy.types import TypeDecorator

from .config import get_settings

_ph = PasswordHasher()  # Argon2id
_DUMMY = _ph.hash("kata-sandi-pembanding")
_fernet = Fernet(get_settings().data_key.encode())


def now() -> datetime:
    return datetime.now(UTC)


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(hashed: str | None, password: str) -> bool:
    """Waktu pemeriksaan sama walau akun tidak ada, agar email terdaftar tidak bisa ditebak."""
    try:
        return _ph.verify(hashed or _DUMMY, password) and hashed is not None
    except (VerifyMismatchError, InvalidHashError):
        return False


def token() -> str:
    return secrets.token_urlsafe(32)


def digest(value: str) -> str:
    return hmac.new(get_settings().secret_key.encode(), value.encode(), hashlib.sha256).hexdigest()


def make_jwt(user_id: uuid.UUID, session_id: uuid.UUID | None, kind: str = "access", minutes: int | None = None) -> str:
    s = get_settings()
    return jwt.encode(
        {"sub": str(user_id), "sid": str(session_id) if session_id else None, "kind": kind,
         "exp": now() + timedelta(minutes=minutes or s.access_minutes)},
        s.secret_key, algorithm="HS256")


def read_jwt(raw: str, kind: str = "access") -> dict | None:
    try:
        data = jwt.decode(raw, get_settings().secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    return data if data.get("kind") == kind else None


def encrypt(value: str) -> str:
    return _fernet.encrypt(value.encode()).decode()


def decrypt(value: str) -> str:
    return _fernet.decrypt(value.encode()).decode()


class Encrypted(TypeDecorator):
    """Kolom teks yang dienkripsi sebelum masuk database."""

    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else encrypt(value)

    def process_result_value(self, value, dialect):
        return None if value is None else decrypt(value)
