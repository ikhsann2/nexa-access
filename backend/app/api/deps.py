import threading
import time
import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..core.db import get_db
from ..core.security import now, read_jwt
from ..models import AuthSession, FamilyGroup, User
from ..services.common import has_consent, touch

DB = Annotated[Session, Depends(get_db)]
bearer = HTTPBearer(auto_error=False)


class In(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def fail(code: int, message: str, kind: str = "error"):
    raise HTTPException(code, {"code": kind, "message": message})


def client_ip(request: Request) -> str:
    if get_settings().serverless:  # diisi oleh Vercel, tidak dapat dipalsukan pengunjung
        return request.headers.get("x-real-ip") or "?"
    return request.client.host if request.client else "?"


class Limiter:
    """Batas permintaan per proses. Untuk beberapa server, pasang juga batas di reverse proxy."""

    def __init__(self):
        self.hits: dict[tuple, list[float]] = {}
        self.lock = threading.Lock()

    def check(self, key: tuple, limit: int, window: int):
        if not get_settings().rate_limit:
            return
        t = time.monotonic()
        with self.lock:
            if len(self.hits) > 50_000:
                self.hits = {k: v for k, v in self.hits.items() if v and v[-1] > t - 3600}
            recent = [x for x in self.hits.get(key, []) if x > t - window]
            if len(recent) >= limit:
                raise HTTPException(429, {"code": "rate_limited", "message": "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi."},
                                    headers={"Retry-After": str(int(recent[0] + window - t) + 1)})
            self.hits[key] = [*recent, t]


limiter = Limiter()


def limit(name: str, times: int, window: int = 60):
    def dep(request: Request):
        limiter.check((name, client_ip(request)), times, window)
    return Depends(dep)


def user_from_token(db: Session, raw: str | None) -> tuple[User, uuid.UUID] | None:
    data = read_jwt(raw) if raw else None
    if not data:
        return None
    s = db.get(AuthSession, uuid.UUID(data["sid"]))
    if not s or s.revoked_at or s.expires_at < now():
        return None
    u = db.get(User, s.user_id)
    return (u, s.id) if u and u.is_active and not u.deleted_at else None


def current(request: Request, db: DB, cred=Depends(bearer)) -> User:
    found = user_from_token(db, cred.credentials if cred else None)
    if not found:
        fail(401, "Silakan masuk kembali.", "unauthenticated")
    user, request.state.session_id = found
    limiter.check(("user", user.id), 300, 60)
    if touch(user):
        db.commit()
    return user


Me = Annotated[User, Depends(current)]


def admin(user: Me) -> User:
    if user.role != "admin":
        fail(403, "Halaman ini hanya untuk administrator.", "forbidden")
    if not user.mfa_enabled:
        fail(403, "Aktifkan verifikasi dua langkah dulu di Pengaturan.", "mfa_required")
    return user


Admin = Annotated[User, Depends(admin)]


def shared_user(db: Session, me: User, owner_id: uuid.UUID, scope: str) -> User:
    """Pemilik data, atau orang yang diberi izin. Orang lain mendapat 404 agar keberadaan akun tidak bocor."""
    owner = db.get(User, owner_id)
    if owner and not owner.deleted_at and (owner.id == me.id or has_consent(db, owner.id, scope, me.id)):
        return owner
    fail(404, "Data tidak ditemukan atau belum dibagikan kepada Anda.", "not_found")


def own(db: Session, model, item_id, me: User):
    x = db.get(model, item_id)
    if not x or x.user_id != me.id or getattr(x, "deleted_at", None):
        fail(404, "Data tidak ditemukan.", "not_found")
    return x


def group_of(db: Session, primary_id) -> FamilyGroup | None:
    return db.scalar(select(FamilyGroup).where(FamilyGroup.primary_id == primary_id))
