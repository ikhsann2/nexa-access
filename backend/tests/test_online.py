"""Fitur kamera tanya jawab dan penyesuaian untuk hosting serverless."""
import json
import time
import uuid

import httpx
import pytest
from pydantic import BaseModel

from app.agents import vision
from app.agents.llm import OpenAILLM, QuotaError, slim
from app.api import assistant
from app.api import emergency as emergency_api
from app.core.config import Settings, get_settings
from app.core.security import digest
from app.services import emergency, worker
from app.services.worker import Pump
from tests.test_ai import picture
from tests.test_core_flows import contact


class Eye:
    def __init__(self, answer):
        self.answer, self.prompts = answer, []

    def see(self, system, prompt, image):
        self.prompts.append(prompt)
        if isinstance(self.answer, Exception):
            raise self.answer
        assert image[:2] == b"\xff\xd8"
        return self.answer


@pytest.fixture
def eye(monkeypatch):
    def use(answer):
        e = Eye(answer)
        monkeypatch.setattr(vision, "get_llm", lambda: e)
        monkeypatch.setattr(assistant, "get_settings", lambda: get_settings().model_copy(update={"llm_provider": "openai", "llm_model": "uji", "llm_api_key": "x", "llm_base_url": "http://x"}))
        return e
    return use


def look(p, question, history=()):
    return p.post("/vision/ask", files={"image": ("a.png", picture("Teh"), "image/png")}, data={"question": question, "history": json.dumps(list(history))})


def test_ask_needs_ai_and_both_consents(make, eye):
    sri = make()
    assert look(sri, "Warna apa ini?").json()["error"]["code"] == "not_configured"
    eye("Merah.")
    sri.consent("camera")
    assert look(sri, "Warna apa ini?").status_code == 403
    sri.consent("ai_processing")
    assert look(sri, "Warna apa ini?").json()["answer"] == "Merah."
    assert sri.get("/vision/sessions").json()[0]["result"] == "Warna apa ini? Merah."


def test_ask_remembers_the_conversation(make, eye):
    sri, e = make(), eye("Di kiri.")
    sri.consent("camera")
    sri.consent("ai_processing")
    look(sri, "Di mana?", [{"q": "Ada gelas?", "a": "Ada."}])
    assert "Ada gelas?" in e.prompts[0] and "Di mana?" in e.prompts[0]
    assert look(sri, "Di mana?", [{"x": 1}]).status_code == 422


@pytest.mark.parametrize("words", ["Boleh saya minum dua tablet obat ini sekaligus?", "Tolong, dada saya sakit sekali"])
def test_ask_safety_runs_before_the_model(make, eye, words):
    sri, e = make(), eye("Boleh.")
    sri.consent("camera")
    sri.consent("ai_processing")
    r = look(sri, words).json()
    assert r["engine"] == "pengaman" and not e.prompts


def test_quota_is_explained(make, eye):
    sri = make()
    eye(QuotaError("habis"))
    sri.consent("camera")
    sri.consent("ai_processing")
    r = look(sri, "Apa ini?")
    assert r.status_code == 429 and "Kuota AI gratis" in r.json()["error"]["message"]


def test_slim_schema_keeps_a_field_named_title():
    class Args(BaseModel):
        title: str
        day: str | None = None
    s = slim(Args.model_json_schema())
    assert s["properties"] == {"title": {"type": "string"}, "day": {"type": "string"}} and s["required"] == ["title"]


def test_gemini_wire_format(monkeypatch):
    seen = []

    def server(req):
        seen.append(json.loads(req.content))
        return httpx.Response(429 if len(seen) > 1 else 200, json={"choices": [{"message": {"role": "assistant", "content": None, "tool_calls": [{"id": "a", "type": "function", "function": {"name": "get_today", "arguments": "{}"}, "extra_content": {"google": {"thought_signature": "tanda"}}}]}}]})
    s = get_settings().model_copy(update={"llm_model": "gemini-x", "llm_api_key": "k", "llm_base_url": "https://generativelanguage.googleapis.com/v1beta/openai"})
    monkeypatch.setattr("app.agents.llm.get_settings", lambda: s)
    llm = OpenAILLM(httpx.MockTransport(server))
    r = llm.chat("s", [], [])
    assert r.raw["tool_calls"][0]["extra_content"]["google"]["thought_signature"] == "tanda" and seen[0]["reasoning_effort"] == "low"
    with pytest.raises(QuotaError):
        llm.chat("s", [], [])


def test_settings_from_vercel(monkeypatch):
    for k in ("DATA_KEY", "SECRET_KEY", "ENVIRONMENT", "RUN_WORKER", "LLM_PROVIDER", "LLM_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    for k, v in {"VERCEL": "1", "VERCEL_ENV": "production", "VERCEL_PROJECT_PRODUCTION_URL": "nexa.vercel.app", "DATABASE_URL": "postgres://a:npg_acak123456@h/db?sslmode=require", "GEMINI_API_KEY": "k"}.items():
        monkeypatch.setenv(k, v)
    s = Settings(_env_file=None)
    assert s.serverless and not s.run_worker and s.environment == "production" and s.web_url == "https://nexa.vercel.app"
    assert s.database_url == "postgresql+psycopg://a:npg_acak123456@h/db?sslmode=require" and s.llm_ready and s.data_key == Settings(_env_file=None).data_key and len(s.secret_key) == 64 and "npg_" not in s.secret_key


def test_watch_finishes_sos_when_the_phone_dies(make, monkeypatch):
    sri = make()
    contact(sri)
    called = []
    monkeypatch.setattr(emergency_api, "get_settings", lambda: get_settings().model_copy(update={"serverless": True}))
    monkeypatch.setattr(emergency_api, "guard", called.append)
    e = sri.post("/emergency/trigger", {"idempotency_key": str(uuid.uuid4()), "drill": True}).json()
    assert str(called[0]) == e["id"]
    assert sri.post("/emergency/watch", {"event_id": e["id"], "token": "salah"}).status_code == 403
    real, start = time.sleep, time.monotonic()
    monkeypatch.setattr(emergency.time, "sleep", lambda s: real(min(s, 0.5)))
    monkeypatch.setattr(emergency.time, "monotonic", lambda: start + (time.perf_counter() - T0) * 12)
    sri.post("/emergency/watch", {"event_id": e["id"], "token": digest(f"watch:{e['id']}")})
    assert sri.get(f"/emergency/events/{e['id']}").json()["status"] != "countdown"


T0 = time.perf_counter()


def test_pump_runs_each_job_only_when_due(monkeypatch):
    ran = []
    monkeypatch.setattr(worker, "run_job", ran.append)
    p = Pump()
    p.run()
    p.run()
    assert sorted(ran) == ["reminders", "safety", "sos"]


def test_jobs_endpoint_is_public_and_harmless(make):
    assert make().c.post("/api/v1/jobs/run").json() == {"status": "ok"}
