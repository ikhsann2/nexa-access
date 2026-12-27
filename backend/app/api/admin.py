import time
import uuid
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy import func, select, update

from ..agents.orchestrator import enabled
from ..agents.tools import AGENTS, ALL, ALWAYS_ON
from ..core.config import get_settings
from ..core.security import now
from ..models import AgentAction, AgentPermission, AuditLog, AuthSession, Device, EmergencyEvent, ErrorLog, SecurityEvent, Subscription, SupportMessage, User, UserProfile
from ..services.common import audit
from ..services.worker import worker
from .deps import DB, Admin, In, fail

router = APIRouter(tags=["Admin"])


class UserPatch(In):
    is_active: bool


class PlanIn(In):
    plan: Literal["free", "personal", "family", "organization"]


class SwitchIn(In):
    enabled: bool
    tool: str = "*"


def page(db, q, limit, offset, fn):
    return {"items": [fn(x) for x in db.scalars(q.limit(limit).offset(offset))], "total": db.scalar(select(func.count()).select_from(q.order_by(None).subquery()))}


@router.get("/admin/overview")
def overview(me: Admin, db: DB):
    s, day = get_settings(), now() - timedelta(days=1)

    def count(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where))
    return {"users": {r: n for r, n in db.execute(select(User.role, func.count()).group_by(User.role))}, "active_24h": count(User, User.last_active_at > day), "devices": count(Device, Device.revoked_at.is_(None)),
            "sos_open": count(EmergencyEvent, EmergencyEvent.status.in_(["sending", "unconfirmed", "failed", "delivered"]), EmergencyEvent.is_drill.is_(False)),
            "sos_failed_24h": count(EmergencyEvent, EmergencyEvent.status == "failed", EmergencyEvent.created_at > day), "errors_24h": count(ErrorLog, ErrorLog.created_at > day),
            "integrations": [
                {"name": "Database", "active": True, "note": "Terhubung"},
                {"name": "Pekerjaan latar", "active": time.time() - worker.last_ok < 30, "note": "Mengirim SOS, pengingat, dan eskalasi"},
                {"name": "Asisten AI (LLM)", "active": s.llm_ready, "note": f"{s.llm_provider} {s.llm_model}" if s.llm_ready else "Isi LLM_PROVIDER, LLM_MODEL, dan LLM_API_KEY"},
                {"name": "Baca tulisan (OCR)", "active": True, "note": "Berjalan di server sendiri"},
                {"name": "Suara ke teks di server", "active": bool(s.stt_model), "note": s.stt_model or "Opsional. Isi STT_MODEL"},
                {"name": "SMS (Twilio)", "active": s.sms_ready, "note": "Siap mengirim" if s.sms_ready else "Isi TWILIO_*. Kontak tanpa aplikasi belum terjangkau"},
                {"name": "Email (SMTP)", "active": s.email_ready, "note": "Siap mengirim" if s.email_ready else "Isi SMTP_*"},
                {"name": "Push ponsel (Expo)", "active": s.expo_push, "note": "Dipakai setelah aplikasi ponsel mendaftarkan token"}]}


@router.get("/admin/users")
def users(me: Admin, db: DB, q: str | None = Query(None, max_length=100), limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    query = select(User).join(UserProfile).order_by(User.created_at.desc())
    if q:
        query = query.where(UserProfile.full_name.icontains(q, autoescape=True) | User.email.icontains(q, autoescape=True))
    plans = {u: p for u, p in db.execute(select(Subscription.user_id, Subscription.plan))}
    return page(db, query, limit, offset, lambda u: {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "is_active": u.is_active, "mfa": u.mfa_enabled, "plan": plans.get(u.id, "free"), "created_at": u.created_at, "last_active_at": u.last_active_at})


@router.patch("/admin/users/{user_id}")
def patch_user(user_id: uuid.UUID, body: UserPatch, me: Admin, db: DB):
    u = db.get(User, user_id) or fail(404, "Pengguna tidak ditemukan.", "not_found")
    if u.id == me.id:
        fail(422, "Anda tidak dapat menonaktifkan akun sendiri.")
    u.is_active = body.is_active
    if not body.is_active:
        db.execute(update(AuthSession).where(AuthSession.user_id == u.id, AuthSession.revoked_at.is_(None)).values(revoked_at=now()))
    audit(db, "admin.user_status", me.id, u.id, is_active=body.is_active)
    db.commit()
    return {"id": u.id, "is_active": u.is_active}


@router.put("/admin/users/{user_id}/plan")
def plan(user_id: uuid.UUID, body: PlanIn, me: Admin, db: DB):
    s = db.scalar(select(Subscription).where(Subscription.user_id == user_id)) or fail(404, "Pengguna tidak ditemukan.", "not_found")
    s.plan = body.plan
    audit(db, "admin.plan", me.id, user_id, plan=body.plan)
    db.commit()
    return {"plan": s.plan}


@router.get("/admin/devices")
def devices(me: Admin, db: DB, limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    return page(db, select(Device).where(Device.revoked_at.is_(None)).order_by(Device.last_seen_at.desc()), limit, offset,
                lambda d: {"id": d.id, "user_id": d.user_id, "kind": d.kind, "platform": d.platform, "battery": d.battery, "last_seen_at": d.last_seen_at})


@router.get("/admin/agents")
def agents(me: Admin, db: DB):
    counts = {}
    for agent, status, n in db.execute(select(AgentAction.agent, AgentAction.status, func.count()).where(AgentAction.created_at > now() - timedelta(days=7)).group_by(AgentAction.agent, AgentAction.status)):
        counts.setdefault(agent, {})[status] = n
    return [{"agent": k, "name": n, "duty": d, "enabled": enabled(db, k), "locked": k in ALWAYS_ON or k == "safety", "actions_7d": counts.get(k, {}),
             "tools": [{"name": t.name, "risk": t.risk, "approval": t.risk != "low", "enabled": enabled(db, k, t.name)} for t in ALL if t.agent == k]} for k, (n, d) in AGENTS.items()]


@router.patch("/admin/agents/{agent}")
def switch(agent: str, body: SwitchIn, me: Admin, db: DB):
    """Tombol henti. SOS dan alarm pengingat tidak terpengaruh karena tidak dijalankan oleh LLM."""
    if agent not in AGENTS or (body.tool != "*" and body.tool not in {t.name for t in ALL if t.agent == agent}):
        fail(404, "Agent tidak ditemukan.", "not_found")
    if agent in ALWAYS_ON or agent == "safety":
        fail(422, "Agent ini menjaga keselamatan dan tidak dapat dihentikan dari sini.")
    p = db.scalar(select(AgentPermission).where(AgentPermission.agent == agent, AgentPermission.tool == body.tool))
    if p:
        p.enabled = body.enabled
    else:
        db.add(AgentPermission(agent=agent, tool=body.tool, enabled=body.enabled))
    audit(db, "admin.agent_switch", me.id, None, agent=agent, tool=body.tool, enabled=body.enabled)
    db.commit()
    return {"agent": agent, "tool": body.tool, "enabled": body.enabled}


@router.get("/admin/actions")
def actions(me: Admin, db: DB, status: str | None = None, limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    """Metadata saja. Isi percakapan dan pengingat tidak ditampilkan kepada admin."""
    q = select(AgentAction).order_by(AgentAction.created_at.desc())
    if status:
        q = q.where(AgentAction.status == status)
    return page(db, q, limit, offset, lambda a: {"id": a.id, "user_id": a.user_id, "agent": a.agent, "tool": a.tool, "risk": a.risk, "status": a.status, "basis": a.basis, "created_at": a.created_at,
                                                 "stages": [s["stage"] for s in a.stages]})


@router.get("/audit/logs")
def audit_logs(me: Admin, db: DB, action: str | None = Query(None, max_length=60), limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    q = select(AuditLog).order_by(AuditLog.created_at.desc())
    if action:
        q = q.where(AuditLog.action.startswith(action, autoescape=True))
    return page(db, q, limit, offset, lambda a: {"id": a.id, "action": a.action, "actor_id": a.actor_id, "subject_id": a.subject_id, "detail": a.detail, "created_at": a.created_at})


@router.get("/admin/security")
def security(me: Admin, db: DB, limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    return page(db, select(SecurityEvent).order_by(SecurityEvent.created_at.desc()), limit, offset, lambda s: {"id": s.id, "kind": s.kind, "user_id": s.user_id, "ip": s.ip, "created_at": s.created_at})


@router.get("/admin/errors")
def errors(me: Admin, db: DB, limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    return page(db, select(ErrorLog).order_by(ErrorLog.created_at.desc()), limit, offset, lambda e: {"id": e.id, "source": e.source, "message": e.message, "created_at": e.created_at})


@router.get("/admin/support")
def support(me: Admin, db: DB, limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0)):
    return page(db, select(SupportMessage).order_by(SupportMessage.created_at.desc()), limit, offset, lambda m: {"id": m.id, "name": m.name, "email": m.email, "message": m.message, "created_at": m.created_at})
