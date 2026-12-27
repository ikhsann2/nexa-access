import logging
import secrets
import uuid
from datetime import timedelta
from typing import Literal

import pyotp
from fastapi import APIRouter, Cookie, Header, Request, Response
from pydantic import EmailStr, Field
from sqlalchemy import select, update

from ..core.config import get_settings
from ..core.security import digest, hash_password, make_jwt, now, read_jwt, token, verify_password
from ..models import AuthSession, FamilyGroup, FamilyMember, OneTimeToken, Subscription, User, UserPreference, UserProfile
from ..services.channels import ChannelError, send_email
from ..services.common import audit, notify, security_event
from .deps import DB, In, Me, client_ip, fail, limit, limiter

router = APIRouter(prefix="/auth", tags=["Autentikasi"])
log = logging.getLogger("nexa")
COOKIE = "nexa_refresh"


class Register(In):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str = Field(min_length=2, max_length=100)
    role: Literal["user", "family", "caregiver"]
    accept_terms: Literal[True]


class Login(In):
    email: EmailStr
    password: str = Field(max_length=128)


class Mfa(In):
    mfa_token: str
    code: str = Field(pattern=r"^\d{6}$")


class Code(In):
    code: str = Field(pattern=r"^\d{6}$")


class EmailIn(In):
    email: EmailStr


class TokenIn(In):
    token: str = Field(max_length=100)


class Reset(TokenIn):
    password: str = Field(min_length=10, max_length=128)


class Pair(Code):
    device_name: str = Field("Ponsel", max_length=80)


class Refresh(In):
    refresh_token: str | None = None


class Password(In):
    password: str = Field(max_length=128)


def new_user(db, role: str, name: str, email=None, password=None) -> User:
    u = User(email=email, password_hash=hash_password(password) if password else None, role=role,
             profile=UserProfile(full_name=name, timezone="Asia/Jakarta"), prefs=UserPreference(simple_mode=role == "user", font_scale=1.2 if role == "user" else 1.0))
    db.add(u)
    db.flush()
    db.add(Subscription(user_id=u.id))
    return u


def one_time(db, purpose: str, minutes: int, raw: str | None = None, **kw) -> str:
    raw = raw or token()
    db.add(OneTimeToken(purpose=purpose, token_hash=digest(f"{purpose}:{raw}"), expires_at=now() + timedelta(minutes=minutes), **kw))
    return raw


def use_token(db, purpose: str, raw: str, consume: bool = True) -> OneTimeToken | None:
    t = db.scalar(select(OneTimeToken).where(OneTimeToken.token_hash == digest(f"{purpose}:{raw}"), OneTimeToken.used_at.is_(None), OneTimeToken.expires_at > now()).with_for_update())
    if t and consume:
        t.used_at = now()
    return t


def short_code(db, purpose: str, **kw) -> str:
    for _ in range(20):
        code = f"{secrets.randbelow(10**6):06d}"
        if not db.scalar(select(OneTimeToken.id).where(OneTimeToken.token_hash == digest(f"{purpose}:{code}"))):
            return one_time(db, purpose, 15, code, **kw)
    fail(503, "Kode belum bisa dibuat. Coba lagi.")


def send_link(user: User, subject: str, path: str, text: str) -> str | None:
    """Mengirim tautan lewat email. Di mode pengembangan tanpa SMTP, tautannya dikembalikan ke layar."""
    s = get_settings()
    link = s.web_url + path
    try:
        send_email(user.email, subject, f"{text}\n\n{link}\n\nAbaikan email ini jika Anda tidak memintanya.")
        return None
    except ChannelError as e:
        log.warning("Email tidak terkirim: %s", e)
        return link if s.dev and not s.email_ready else None


def open_session(db, request: Request, response: Response, user: User, native: bool) -> dict:
    raw = token()
    s = AuthSession(user_id=user.id, token_hash=digest(raw), user_agent=(request.headers.get("user-agent") or "")[:200], expires_at=now() + timedelta(days=get_settings().refresh_days))
    db.add(s)
    db.flush()
    audit(db, "auth.login", user.id)
    db.commit()
    return issue(response, user, s, raw, native)


def issue(response: Response, user: User, s: AuthSession, raw: str, native: bool) -> dict:
    out = {"access_token": make_jwt(user.id, s.id), "expires_in": get_settings().access_minutes * 60, "role": user.role}
    if native:
        out["refresh_token"] = raw
    else:
        response.set_cookie(COOKIE, raw, httponly=True, secure=not get_settings().dev, samesite="strict", path="/api/v1/auth", max_age=get_settings().refresh_days * 86400)
    return out


def is_native(client: str | None) -> bool:
    return client == "mobile"


@router.post("/register", status_code=201, dependencies=[limit("register", 10, 600)])
def register(body: Register, request: Request, response: Response, db: DB, x_client: str | None = Header(None)):
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        fail(409, "Email ini sudah terdaftar. Silakan masuk atau pakai Lupa kata sandi.", "email_taken")
    u = new_user(db, body.role, body.full_name, email, body.password)
    raw = one_time(db, "verify", 60 * 24, user_id=u.id)
    audit(db, "auth.registered", u.id, role=u.role)
    out = open_session(db, request, response, u, is_native(x_client))
    return out | {"dev_link": send_link(u, "Verifikasi email NEXA ACCESS", f"/verifikasi?token={raw}", "Buka tautan ini untuk memastikan email Anda.")}


@router.post("/login", dependencies=[limit("login", 20)])
def login(body: Login, request: Request, response: Response, db: DB, x_client: str | None = Header(None)):
    email = body.email.lower()
    limiter.check(("login-email", email), 8, 300)
    u = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
    if not verify_password(u.password_hash if u else None, body.password) or not u.is_active:
        security_event(db, "login_failed", u.id if u else None, client_ip(request))
        db.commit()
        fail(401, "Email atau kata sandi tidak cocok.", "bad_credentials")
    if u.mfa_enabled:
        return {"mfa_required": True, "mfa_token": make_jwt(u.id, None, "mfa", 5)}
    return open_session(db, request, response, u, is_native(x_client))


@router.post("/mfa", dependencies=[limit("mfa", 10)])
def mfa_login(body: Mfa, request: Request, response: Response, db: DB, x_client: str | None = Header(None)):
    data = read_jwt(body.mfa_token, "mfa")
    u = db.get(User, uuid.UUID(data["sub"])) if data else None
    if not u:
        fail(401, "Waktu habis. Silakan masuk lagi.", "unauthenticated")
    limiter.check(("mfa-user", u.id), 5, 300)
    if not pyotp.TOTP(u.mfa_secret).verify(body.code, valid_window=1):
        security_event(db, "mfa_failed", u.id, client_ip(request))
        db.commit()
        fail(401, "Kode tidak cocok.", "bad_code")
    return open_session(db, request, response, u, is_native(x_client))


@router.post("/pair", dependencies=[limit("pair", 8, 300)])
def pair(body: Pair, request: Request, response: Response, db: DB, x_client: str | None = Header(None)):
    """Masuk tanpa kata sandi memakai kode 6 angka dari keluarga, atau dari perangkat lama."""
    limiter.check(("pair-global",), 200, 300)
    t = use_token(db, "pair", body.code)
    if not t:
        security_event(db, "pair_failed", None, client_ip(request))
        db.commit()
        fail(400, "Kode salah atau sudah kedaluwarsa. Minta kode baru.", "bad_code")
    if t.user_id:
        return open_session(db, request, response, db.get(User, t.user_id), is_native(x_client))
    g = db.get(FamilyGroup, t.group_id)
    if g.primary_id:
        fail(409, "Grup ini sudah memiliki pengguna utama.")
    u = new_user(db, "user", t.data["name"])
    g.primary_id = u.id
    db.add(FamilyMember(group_id=g.id, user_id=u.id, member_role="primary"))
    notify(db, g.owner_id, "family", "Ponsel terhubung", f"{u.name} sudah masuk ke NEXA ACCESS. Izin melihat data diatur oleh {u.name}.")
    audit(db, "family.paired", u.id, group=str(g.id))
    return open_session(db, request, response, u, is_native(x_client))


@router.post("/refresh", dependencies=[limit("refresh", 60)])
def refresh(request: Request, response: Response, db: DB, body: Refresh | None = None, x_client: str | None = Header(None), cookie: str | None = Cookie(None, alias=COOKIE)):
    native = is_native(x_client)
    if not native and x_client != "web":
        fail(403, "Permintaan ditolak.", "csrf")  # header khusus tidak dapat dikirim situs lain tanpa izin CORS
    raw = (body.refresh_token if body else None) if native else cookie
    if not raw:
        fail(401, "Silakan masuk.", "unauthenticated")
    h = digest(raw)
    s = db.scalar(select(AuthSession).where((AuthSession.token_hash == h) | (AuthSession.prev_hash == h)).with_for_update())
    if not s or s.revoked_at or s.expires_at < now():
        fail(401, "Silakan masuk kembali.", "unauthenticated")
    if s.prev_hash == h:
        if now() - s.rotated_at < timedelta(seconds=15):
            fail(409, "Sesi baru saja diperbarui. Coba lagi.", "just_rotated")
        s.revoked_at = now()
        security_event(db, "refresh_reuse", s.user_id, client_ip(request))
        db.commit()
        fail(401, "Sesi dihentikan demi keamanan. Silakan masuk kembali.", "unauthenticated")
    u = db.get(User, s.user_id)
    if not u.is_active or u.deleted_at:
        fail(401, "Akun tidak aktif.", "unauthenticated")
    new = token()
    s.prev_hash, s.token_hash, s.rotated_at = h, digest(new), now()
    db.commit()
    return issue(response, u, s, new, native)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, me: Me, db: DB):
    db.get(AuthSession, request.state.session_id).revoked_at = now()
    audit(db, "auth.logout", me.id)
    db.commit()
    response.delete_cookie(COOKIE, path="/api/v1/auth")


@router.post("/forgot-password", dependencies=[limit("forgot", 5, 300)])
def forgot(body: EmailIn, db: DB):
    if not get_settings().dev and not get_settings().email_ready:  # sama untuk semua email, jadi tidak membocorkan siapa yang terdaftar
        fail(503, "Server ini belum bisa mengirim email, jadi kata sandi belum bisa diatur ulang. Hubungi pengelola lewat halaman Kontak.", "email_not_configured")
    u = db.scalar(select(User).where(User.email == body.email.lower(), User.deleted_at.is_(None)))
    link = None
    if u:
        raw = one_time(db, "reset", 30, user_id=u.id)
        db.commit()
        link = send_link(u, "Atur ulang kata sandi NEXA ACCESS", f"/atur-ulang?token={raw}", "Buka tautan ini untuk membuat kata sandi baru. Berlaku 30 menit.")
    return {"message": "Jika email terdaftar, tautan akan dikirim.", "dev_link": link}


@router.post("/reset-password", dependencies=[limit("reset", 10, 300)])
def reset(body: Reset, db: DB):
    t = use_token(db, "reset", body.token)
    if not t:
        fail(400, "Tautan sudah tidak berlaku. Minta tautan baru.", "bad_token")
    u = db.get(User, t.user_id)
    u.password_hash = hash_password(body.password)
    db.execute(update(AuthSession).where(AuthSession.user_id == u.id, AuthSession.revoked_at.is_(None)).values(revoked_at=now()))
    security_event(db, "password_reset", u.id)
    db.commit()
    return {"message": "Kata sandi baru tersimpan. Semua perangkat lain sudah dikeluarkan."}


@router.post("/verify-email", dependencies=[limit("verify", 20, 300)])
def verify_email(body: TokenIn, db: DB):
    t = use_token(db, "verify", body.token)
    if not t:
        fail(400, "Tautan sudah tidak berlaku.", "bad_token")
    db.get(User, t.user_id).email_verified_at = now()
    db.commit()
    return {"message": "Email sudah diverifikasi."}


@router.post("/resend-verification", dependencies=[limit("resend", 3, 300)])
def resend(me: Me, db: DB):
    if not me.email or me.email_verified_at:
        return {"dev_link": None}
    raw = one_time(db, "verify", 60 * 24, user_id=me.id)
    db.commit()
    return {"dev_link": send_link(me, "Verifikasi email NEXA ACCESS", f"/verifikasi?token={raw}", "Buka tautan ini untuk memastikan email Anda.")}


@router.post("/mfa/setup")
def mfa_setup(me: Me, db: DB):
    if me.mfa_enabled:
        fail(409, "Verifikasi dua langkah sudah aktif.")
    me.mfa_secret = pyotp.random_base32()
    db.commit()
    return {"secret": me.mfa_secret, "uri": pyotp.TOTP(me.mfa_secret).provisioning_uri(me.email or me.name, issuer_name="NEXA ACCESS")}


@router.post("/mfa/enable")
def mfa_enable(body: Code, me: Me, db: DB):
    limiter.check(("mfa-user", me.id), 5, 300)
    if not me.mfa_secret or not pyotp.TOTP(me.mfa_secret).verify(body.code, valid_window=1):
        fail(400, "Kode tidak cocok. Pastikan jam ponsel sudah benar.", "bad_code")
    me.mfa_enabled = True
    security_event(db, "mfa_enabled", me.id)
    db.commit()
    return {"mfa_enabled": True}


@router.post("/mfa/disable")
def mfa_disable(body: Password, me: Me, db: DB):
    limiter.check(("password-check", me.id), 5, 300)
    if me.role == "admin":
        fail(403, "Verifikasi dua langkah wajib untuk administrator.")
    if not verify_password(me.password_hash, body.password):
        fail(400, "Kata sandi tidak cocok.", "bad_credentials")
    me.mfa_enabled, me.mfa_secret = False, None
    security_event(db, "mfa_disabled", me.id)
    db.commit()
    return {"mfa_enabled": False}


@router.get("/sessions")
def sessions(request: Request, me: Me, db: DB):
    rows = db.scalars(select(AuthSession).where(AuthSession.user_id == me.id, AuthSession.revoked_at.is_(None), AuthSession.expires_at > now()).order_by(AuthSession.created_at.desc()))
    return [{"id": s.id, "user_agent": s.user_agent, "created_at": s.created_at, "last_used_at": s.rotated_at or s.created_at, "current": s.id == request.state.session_id} for s in rows]


@router.delete("/sessions/{session_id}", status_code=204)
def revoke(session_id: uuid.UUID, me: Me, db: DB):
    s = db.get(AuthSession, session_id)
    if not s or s.user_id != me.id:
        fail(404, "Sesi tidak ditemukan.", "not_found")
    s.revoked_at = now()
    audit(db, "auth.session_revoked", me.id)
    db.commit()


@router.post("/link-code")
def link_code(me: Me, db: DB):
    """Kode untuk masuk di perangkat baru, dibuat dari perangkat yang sudah masuk."""
    if me.role != "user":
        fail(403, "Fitur ini untuk pengguna utama.")
    code = short_code(db, "pair", user_id=me.id)
    audit(db, "auth.link_code", me.id)
    db.commit()
    return {"code": code, "expires_in": 900}
