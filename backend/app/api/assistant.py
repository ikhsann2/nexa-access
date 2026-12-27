import time
import uuid
from typing import Literal

from fastapi import APIRouter, File, Form, Query, UploadFile
from pydantic import Field, TypeAdapter, ValidationError
from sqlalchemy import delete, func, select

from ..agents import policy, vision
from ..agents.llm import LLMError, QuotaError, transcribe
from ..agents.orchestrator import decide, enabled, respond
from ..agents.tools import AGENTS
from ..core.config import get_settings
from ..models import AgentAction, AgentMessage, AgentSession, VisionSession
from ..services.common import audit, has_consent, record_error
from .deps import DB, In, Me, fail, limiter, own

router = APIRouter(tags=["Asisten AI"])
MAX_IMAGE, MAX_AUDIO = 8 * 1024 * 1024, 10 * 1024 * 1024


class Say(In):
    text: str = Field(min_length=1, max_length=1000)
    session_id: uuid.UUID | None = None


class ObjectsIn(In):
    """Hasil deteksi yang dijalankan di perangkat pengguna. Fotonya tidak dikirim."""
    summary: str = Field(max_length=500)
    confidence: float | None = Field(None, ge=0, le=1)
    duration_ms: int = Field(ge=0, le=600000)


async def read(file: UploadFile, size: int) -> bytes:
    data = await file.read(size + 1)
    if len(data) > size:
        fail(413, "File terlalu besar.")
    return data


@router.get("/assistant/status")
def status(me: Me, db: DB):
    s = get_settings()
    return {"llm": s.llm_ready, "llm_enabled": enabled(db, "assistant"), "consent": has_consent(db, me.id, "ai_processing"), "scene_description": s.llm_ready, "server_speech": bool(s.stt_model),
            "ocr": True, "objects_on_device": True}


@router.post("/assistant/message")
def message(body: Say, me: Me, db: DB):
    limiter.check(("ai", me.id), 20, 60)
    out = respond(db, me, body.text, body.session_id)
    db.commit()
    return out


@router.post("/assistant/transcribe")
async def speech(me: Me, db: DB, audio: UploadFile = File()):
    limiter.check(("ai", me.id), 20, 60)
    if not get_settings().stt_model:
        fail(503, "Pengenal suara di server belum diaktifkan. Pakai suara dari browser atau ketik.", "not_configured")
    if not (has_consent(db, me.id, "ai_processing") and has_consent(db, me.id, "microphone")):
        fail(403, "Izinkan mikrofon dan layanan AI luar dulu di Pengaturan.", "consent_required")
    data = await read(audio, MAX_AUDIO)
    from starlette.concurrency import run_in_threadpool
    try:
        return {"text": await run_in_threadpool(transcribe, data, audio.filename or "suara.webm")}
    except LLMError as e:
        record_error("stt", str(e))
        fail(502, "Suara belum bisa diubah menjadi teks. Coba lagi atau ketik.", "ai_unavailable")


@router.get("/assistant/sessions")
def sessions(me: Me, db: DB, limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
    rows = db.scalars(select(AgentSession).where(AgentSession.user_id == me.id).order_by(AgentSession.updated_at.desc()).limit(limit).offset(offset))
    return [{"id": s.id, "title": s.title, "updated_at": s.updated_at} for s in rows]


@router.get("/assistant/sessions/{session_id}")
def messages(session_id: uuid.UUID, me: Me, db: DB):
    s = own(db, AgentSession, session_id, me)
    rows = db.scalars(select(AgentMessage).where(AgentMessage.session_id == s.id).order_by(AgentMessage.created_at).limit(200))
    return {"id": s.id, "title": s.title, "messages": [{"id": m.id, "role": m.role, "content": m.content, "engine": m.engine, "created_at": m.created_at} for m in rows]}


@router.delete("/assistant/sessions", status_code=204)
def clear(me: Me, db: DB):
    db.execute(delete(AgentSession).where(AgentSession.user_id == me.id))
    audit(db, "assistant.history_deleted", me.id)
    db.commit()


@router.post("/vision/analyze", tags=["Kamera"])
async def analyze(me: Me, db: DB, image: UploadFile = File(), mode: Literal["read", "describe"] = Form("read")):
    limiter.check(("vision", me.id), 20, 60)
    if not enabled(db, "vision"):
        fail(503, "Asisten kamera sedang dihentikan administrator.", "agent_stopped")
    if not has_consent(db, me.id, "camera"):
        fail(403, "Izinkan kamera dulu.", "consent_required")
    if mode == "describe":
        if not get_settings().llm_ready:
            fail(503, "Penjelasan suasana membutuhkan layanan AI yang belum diaktifkan. Baca tulisan dan Kenali benda tetap bisa dipakai.", "not_configured")
        if not has_consent(db, me.id, "ai_processing"):
            fail(403, "Fitur ini mengirim foto ke layanan AI luar. Izinkan dulu di Pengaturan.", "consent_required")
    data = await read(image, MAX_IMAGE)
    from starlette.concurrency import run_in_threadpool
    try:
        out = await run_in_threadpool(lambda: vision.analyze(vision.load(data), mode))
    except vision.ImageError as e:
        fail(422, str(e), "bad_image")
    except QuotaError:
        fail(429, "Kuota AI gratis sedang habis. Coba lagi nanti.", "quota")
    except LLMError as e:
        record_error("vision", str(e))
        fail(502, "Foto belum bisa dijelaskan. Coba lagi sebentar.", "ai_unavailable")
    v = VisionSession(user_id=me.id, mode=mode, engine=out["engine"], result=out["text"], confidence=out["confidence"], duration_ms=out["duration_ms"])
    db.add(v)
    db.add(AgentAction(user_id=me.id, agent="vision", tool=mode, args="{}", summary="Menganalisis foto dari pengguna", risk="low", basis="Foto dikirim pengguna", status="executed"))
    db.commit()
    return out | {"id": v.id}


class Turn(In):
    q: str = Field(max_length=300)
    a: str = Field(max_length=1500)


@router.post("/vision/ask", tags=["Kamera"])
async def vision_ask(me: Me, db: DB, image: UploadFile = File(), question: str = Form(min_length=1, max_length=300), history: str = Form("[]", max_length=8000)):
    """Tanya jawab tentang gambar kamera saat ini. Fotonya tidak disimpan."""
    from starlette.concurrency import run_in_threadpool
    limiter.check(("vision", me.id), 20, 60)
    if policy.EMERGENCY.search(question):
        return {"answer": policy.EMERGENCY_REPLY, "engine": "pengaman", "client_action": {"type": "navigate", "to": "darurat"}}
    if policy.MEDICAL.search(question):
        return {"answer": policy.MEDICAL_REPLY, "engine": "pengaman", "client_action": None}
    if not enabled(db, "vision"):
        fail(503, "Asisten kamera sedang dihentikan administrator.", "agent_stopped")
    if not get_settings().llm_ready:
        fail(503, "Tanya jawab kamera membutuhkan layanan AI yang belum diaktifkan. Deteksi langsung tetap bisa dipakai.", "not_configured")
    if not (has_consent(db, me.id, "camera") and has_consent(db, me.id, "ai_processing")):
        fail(403, "Izinkan kamera dan layanan AI luar dulu.", "consent_required")
    try:
        turns = [(t.q, t.a) for t in TypeAdapter(list[Turn]).validate_json(history)[-4:]]
    except ValidationError:
        fail(422, "Riwayat percakapan tidak sah.")
    data, start = await read(image, MAX_IMAGE), time.monotonic()
    try:
        answer = await run_in_threadpool(lambda: vision.ask(vision.load(data), question, turns))
    except vision.ImageError as e:
        fail(422, str(e), "bad_image")
    except QuotaError:
        fail(429, "Kuota AI gratis sedang habis. Coba lagi nanti. Deteksi langsung tetap bisa dipakai.", "quota")
    except LLMError as e:
        record_error("vision", str(e))
        fail(502, "AI belum bisa menjawab. Coba lagi sebentar.", "ai_unavailable")
    engine = f"llm:{get_settings().llm_model}"[:40]
    db.add(VisionSession(user_id=me.id, mode="ask", engine=engine, result=f"{question} {answer}", confidence=None, duration_ms=int((time.monotonic() - start) * 1000)))
    db.commit()
    return {"answer": answer or "Saya belum bisa melihatnya dengan jelas.", "engine": engine, "client_action": None}


@router.post("/vision/objects", status_code=201, tags=["Kamera"])
def objects(body: ObjectsIn, me: Me, db: DB):
    if not has_consent(db, me.id, "camera"):
        fail(403, "Izinkan kamera dulu.", "consent_required")
    v = VisionSession(user_id=me.id, mode="objects", engine="coco-ssd (di perangkat)", result=body.summary, confidence=body.confidence, duration_ms=body.duration_ms)
    db.add(v)
    db.commit()
    return {"id": v.id}


@router.get("/vision/sessions", tags=["Kamera"])
def vision_sessions(me: Me, db: DB, limit: int = Query(20, ge=1, le=100)):
    rows = db.scalars(select(VisionSession).where(VisionSession.user_id == me.id).order_by(VisionSession.created_at.desc()).limit(limit))
    return [{"id": v.id, "mode": v.mode, "engine": v.engine, "result": v.result, "confidence": v.confidence, "created_at": v.created_at} for v in rows]


def action_out(a: AgentAction) -> dict:
    return {"id": a.id, "agent": a.agent, "tool": a.tool, "summary": a.summary, "risk": a.risk, "basis": a.basis, "status": a.status, "result": a.result, "stages": a.stages, "created_at": a.created_at}


@router.get("/agents/status", tags=["Agent"])
def agents(me: Me, db: DB):
    return [{"agent": k, "name": n, "duty": d, "enabled": enabled(db, k)} for k, (n, d) in AGENTS.items()]


@router.get("/agents/actions", tags=["Agent"])
def actions(me: Me, db: DB, limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0)):
    q = select(AgentAction).where(AgentAction.user_id == me.id)
    return {"items": [action_out(a) for a in db.scalars(q.order_by(AgentAction.created_at.desc()).limit(limit).offset(offset))], "total": db.scalar(select(func.count()).select_from(q.subquery()))}


def _decide(action_id, me, db, approve):
    a = db.scalar(select(AgentAction).where(AgentAction.id == action_id, AgentAction.user_id == me.id).with_for_update())
    if not a:
        fail(404, "Tindakan tidak ditemukan.", "not_found")
    if a.status != "proposed":
        fail(409, "Tindakan ini sudah diputuskan.", "already_decided")
    client = decide(db, me, a, approve)
    if a.session_id and me.prefs.save_conversations:
        db.add(AgentMessage(session_id=a.session_id, role="assistant", content=a.result, engine="tindakan"))
    db.commit()
    return action_out(a) | {"client_action": client}


@router.post("/agents/actions/{action_id}/approve", tags=["Agent"])
def approve(action_id: uuid.UUID, me: Me, db: DB):
    return _decide(action_id, me, db, True)


@router.post("/agents/actions/{action_id}/reject", tags=["Agent"])
def reject(action_id: uuid.UUID, me: Me, db: DB):
    return _decide(action_id, me, db, False)
