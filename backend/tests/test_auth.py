import pyotp
import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.models import AuditLog, SecurityEvent, User
from tests.conftest import Person

REG = {"email": "a@example.com", "password": "rahasia-panjang", "full_name": "Ani", "role": "family", "accept_terms": True}
M = {"X-Client": "mobile"}


def test_register_login_and_argon2(client, db):
    assert client.post("/api/v1/auth/register", json=REG).status_code == 201
    assert client.post("/api/v1/auth/register", json=REG).status_code == 409
    u = db.scalar(select(User))
    assert u.password_hash.startswith("$argon2id$")
    assert client.post("/api/v1/auth/login", json={"email": "A@example.com", "password": "rahasia-panjang"}).status_code == 200
    bad = client.post("/api/v1/auth/login", json={"email": "a@example.com", "password": "salah"})
    none = client.post("/api/v1/auth/login", json={"email": "x@example.com", "password": "salah"})
    assert bad.status_code == none.status_code == 401 and bad.json() == none.json()


def test_cannot_register_as_admin(client):
    assert client.post("/api/v1/auth/register", json=REG | {"role": "admin"}).status_code == 422


def test_validation_message(client):
    r = client.post("/api/v1/auth/register", json=REG | {"password": "x"})
    assert r.status_code == 422 and "password" in r.json()["error"]["fields"]


def test_refresh_rotation_and_reuse(client, db):
    old = client.post("/api/v1/auth/register", json=REG, headers=M).json()["refresh_token"]
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": old}, headers=M)
    new = r.json()["refresh_token"]
    assert new != old
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": old}, headers=M).status_code == 409  # dua tab bersamaan
    db.execute(text("UPDATE auth_sessions SET rotated_at = now() - interval '1 minute'"))
    db.commit()
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": old}, headers=M).status_code == 401  # token curian
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": new}, headers=M).status_code == 401
    assert db.scalar(select(SecurityEvent).where(SecurityEvent.kind == "refresh_reuse"))


def test_web_cookie_is_httponly_and_csrf_protected(client):
    r = client.post("/api/v1/auth/register", json=REG)
    assert "refresh_token" not in r.json()
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert client.post("/api/v1/auth/refresh").status_code == 403
    assert client.post("/api/v1/auth/refresh", headers={"X-Client": "web"}).status_code == 200


def test_logout_revokes_access_token(make):
    p = make()
    assert p.post("/auth/logout").status_code == 204
    assert p.get("/users/me").status_code == 401


def test_password_reset(client):
    p = client.post("/api/v1/auth/register", json=REG, headers=M).json()
    link = client.post("/api/v1/auth/forgot-password", json={"email": REG["email"]}).json()["dev_link"]
    assert client.post("/api/v1/auth/forgot-password", json={"email": "tak@ada.com"}).json()["dev_link"] is None
    tok = link.split("token=")[1]
    assert client.post("/api/v1/auth/reset-password", json={"token": tok, "password": "kata-sandi-baru"}).status_code == 200
    assert client.post("/api/v1/auth/reset-password", json={"token": tok, "password": "kata-sandi-baru"}).status_code == 400
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {p['access_token']}"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": REG["email"], "password": "kata-sandi-baru"}).status_code == 200


def test_email_verification(client):
    r = client.post("/api/v1/auth/register", json=REG, headers=M).json()
    p = Person(client, r["access_token"])
    assert p.get("/users/me").json()["email_verified"] is False
    client.post("/api/v1/auth/verify-email", json={"token": r["dev_link"].split("token=")[1]})
    assert p.get("/users/me").json()["email_verified"] is True


def test_mfa_login(client):
    p = Person(client, client.post("/api/v1/auth/register", json=REG, headers=M).json()["access_token"])
    secret = p.post("/auth/mfa/setup").json()["secret"]
    assert p.post("/auth/mfa/enable", {"code": "000000"}).status_code == 400
    assert p.post("/auth/mfa/enable", {"code": pyotp.TOTP(secret).now()}).status_code == 200
    r = client.post("/api/v1/auth/login", json={"email": REG["email"], "password": REG["password"]}, headers=M).json()
    assert r["mfa_required"] and "access_token" not in r
    # Token MFA tidak dapat dipakai sebagai token akses.
    assert client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {r['mfa_token']}"}).status_code == 401
    ok = client.post("/api/v1/auth/mfa", json={"mfa_token": r["mfa_token"], "code": pyotp.TOTP(secret).now()}, headers=M)
    assert ok.status_code == 200 and ok.json()["access_token"]


def test_pairing_without_password(client, make):
    rani = make("family", "Rani")
    code = rani.post("/family/pairing", {"name": "Ibu Sri"}).json()["code"]
    r = client.post("/api/v1/auth/pair", json={"code": code}, headers=M)
    sri = Person(client, r.json()["access_token"])
    assert sri.get("/users/me").json()["full_name"] == "Ibu Sri"
    assert client.post("/api/v1/auth/pair", json={"code": code}, headers=M).status_code == 400
    over = rani.get("/family/overview").json()["people"][0]
    assert over["name"] == "Ibu Sri" and over["agenda"] is None and over["last_active_at"] is None
    link = sri.post("/auth/link-code").json()["code"]
    assert Person(client, client.post("/api/v1/auth/pair", json={"code": link}, headers=M).json()["access_token"]).id == sri.id


def test_admin_needs_mfa(client, make, db):
    p = make("family", "Nadia")
    assert p.get("/admin/overview").status_code == 403
    db.execute(text("UPDATE users SET role='admin'"))
    db.commit()
    assert p.get("/admin/overview").json()["error"]["code"] == "mfa_required"
    s = p.post("/auth/mfa/setup").json()["secret"]
    p.post("/auth/mfa/enable", {"code": pyotp.TOTP(s).now()})
    assert p.get("/admin/overview").status_code == 200
    for path in ("users", "devices", "agents", "actions", "security", "errors", "support"):
        assert p.get(f"/admin/{path}").status_code == 200, path
    assert p.get("/audit/logs").json()["total"] >= 1


def test_audit_log_is_append_only(make, db):
    make()
    assert db.scalar(select(AuditLog))
    for q in ("UPDATE audit_logs SET action='x'", "DELETE FROM audit_logs"):
        with pytest.raises(DBAPIError):
            db.execute(text(q))
        db.rollback()


def test_sensitive_columns_are_encrypted(make, db):
    sri = make()
    sri.patch("/users/me", {"phone": "+628123456789"})
    sri.post("/reminders", {"title": "Obat darah tinggi", "kind": "medication", "start_date": "2026-01-01", "at_time": "08:00", "recurrence": "daily"})
    assert "628123456789" not in db.scalar(text("SELECT phone FROM user_profiles"))
    assert "Obat" not in db.scalar(text("SELECT title FROM reminders"))


def test_all_private_routes_need_login(client):
    public = {"/api/v1/health", "/api/v1/pricing", "/api/v1/support", "/api/v1/family/scopes", "/api/v1/devices/{device_id}/signals"}
    spec = client.get("/openapi.json").json()
    checked = 0
    for path, ops in spec["paths"].items():
        if path in public or path.startswith("/api/v1/auth/") and not any(x in path for x in ("sessions", "logout", "mfa/", "link-code", "resend")):
            continue
        for method in ops:
            url = path.replace("{agent}", "vision")
            for part in ("device_id", "member_id", "reminder_id", "contact_id", "event_id", "session_id", "action_id", "user_id", "notification_id"):
                url = url.replace("{" + part + "}", "00000000-0000-0000-0000-000000000000")
            assert client.request(method, url).status_code == 401, (method, path)
            checked += 1
    assert checked > 60


def test_rate_limit(client):
    from app.core.config import get_settings
    get_settings().rate_limit = True
    try:
        codes = [client.post("/api/v1/auth/login", json={"email": "z@example.com", "password": "x"}).status_code for _ in range(10)]
    finally:
        get_settings().rate_limit = False
    assert codes[0] == 401 and codes[-1] == 429


def test_delete_account_and_export(make, client, db):
    sri = make()
    sri.post("/reminders", {"title": "Jalan pagi", "kind": "activity", "start_date": "2026-01-01", "at_time": "06:00", "recurrence": "daily"})
    assert sri.get("/users/me/export").json()["reminders"][0]["title"] == "Jalan pagi"
    assert sri.post("/users/me/delete", {"confirm": "HAPUS", "password": "salah"}).status_code == 400
    assert sri.post("/users/me/delete", {"confirm": "HAPUS", "password": "rahasia-panjang"}).status_code == 204
    assert db.scalar(text("SELECT count(*) FROM reminders")) == 0
    assert db.scalar(text("SELECT count(*) FROM audit_logs WHERE action='user.deleted'")) == 1
