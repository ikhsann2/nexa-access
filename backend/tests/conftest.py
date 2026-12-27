import os
import uuid

os.environ.update(ENVIRONMENT="test", RUN_WORKER="false", RATE_LIMIT="false", LLM_PROVIDER="none", LLM_API_KEY="", TWILIO_ACCOUNT_SID="", TWILIO_AUTH_TOKEN="", TWILIO_FROM="", SMTP_HOST="",
                  SECRET_KEY="kunci-khusus-pengujian-1234567890-abcdef", DATA_KEY="ZmDfcTF7_60GrrY167zsiPd67pEvs0aGOv2oasOM1Pg=",
                  DATABASE_URL=os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://nexa:nexa@localhost:5432/nexa_test"))

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from alembic import command
from app.core.db import Base, SessionLocal, engine
from app.main import app


@pytest.fixture(scope="session", autouse=True)
def schema():
    with engine.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    command.upgrade(cfg, "head")


@pytest.fixture(autouse=True)
def clean(schema):
    yield
    with engine.begin() as c:
        c.execute(text("TRUNCATE " + ",".join(t.name for t in Base.metadata.sorted_tables) + " CASCADE"))


@pytest.fixture
def db():
    with SessionLocal() as s:
        yield s


class Person:
    """Klien API yang sudah masuk."""

    def __init__(self, client, token, uid=None):
        self.c, self.h = client, {"Authorization": f"Bearer {token}"}
        self.id = uid or self.get("/users/me").json()["id"]

    def _call(self, method, path, **kw):
        return self.c.request(method, "/api/v1" + path, headers=self.h | kw.pop("headers", {}), **kw)

    def get(self, p, **kw):
        return self._call("GET", p, **kw)

    def post(self, p, json=None, **kw):
        return self._call("POST", p, json=json, **kw)

    def patch(self, p, json):
        return self._call("PATCH", p, json=json)

    def put(self, p, json):
        return self._call("PUT", p, json=json)

    def delete(self, p):
        return self._call("DELETE", p)

    def consent(self, scope, to=None, granted=True):
        r = self.put("/consents", {"scope": scope, "granted": granted, "grantee_id": to})
        assert r.status_code == 200, r.text


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def make(client):
    def _make(role="user", name="Ibu Sri"):
        r = client.post("/api/v1/auth/register", json={"email": f"{uuid.uuid4().hex}@example.com", "password": "rahasia-panjang", "full_name": name, "role": role, "accept_terms": True}, headers={"X-Client": "mobile"})
        assert r.status_code == 201, r.text
        return Person(client, r.json()["access_token"])
    return _make


@pytest.fixture
def family(make):
    """Ibu Sri (pengguna utama) dengan Rani (keluarga) yang belum diberi izin apa pun."""
    sri, rani = make(), make("family", "Rani")
    t = sri.post("/family/invite", {"role": "family"}).json()["token"]
    assert rani.post("/family/accept", {"token": t}).status_code == 200
    return sri, rani
