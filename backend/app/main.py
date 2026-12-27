import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from .api import admin, assistant, auth, emergency, family, public, reminders, users
from .core.config import get_settings
from .services.common import record_error
from .services.realtime import hub
from .services.worker import pump, worker

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    hub.loop = asyncio.get_running_loop()
    if settings.run_worker:
        worker.start()
    yield
    worker.stopped.set()


app = FastAPI(title="NEXA ACCESS API", version="0.1.0", lifespan=lifespan, docs_url="/docs" if settings.dev else None, redoc_url=None, openapi_url="/openapi.json" if settings.dev else None)
app.add_middleware(CORSMiddleware, allow_origins=[settings.web_url], allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type", "X-Client", "X-Device"])


@app.middleware("http")
async def headers(request: Request, call_next):
    if int(request.headers.get("content-length") or 0) > 12 * 1024 * 1024:
        return JSONResponse({"error": {"code": "too_large", "message": "File terlalu besar."}}, 413)
    response = await call_next(request)
    if settings.serverless and request.url.path.startswith("/api/v1/") and not request.url.path.endswith("/watch"):
        names = pump.due()
        if names:
            await run_in_threadpool(pump.run, names)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    if not settings.dev:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


@app.exception_handler(HTTPException)
async def http_error(_, e: HTTPException):
    detail = e.detail if isinstance(e.detail, dict) else {"code": "error", "message": {404: "Alamat tidak ditemukan.", 405: "Metode tidak didukung."}.get(e.status_code, "Permintaan ditolak.")}
    return JSONResponse({"error": detail}, e.status_code, headers=e.headers)


@app.exception_handler(RequestValidationError)
async def invalid(_, e: RequestValidationError):
    fields = {".".join(str(p) for p in x["loc"][1:]) or "body": x["msg"].removeprefix("Value error, ") for x in e.errors()}
    return JSONResponse({"error": {"code": "invalid", "message": "Ada isian yang belum benar.", "fields": fields}}, 422)


@app.exception_handler(Exception)
async def crash(request: Request, e: Exception):
    logging.getLogger("nexa").exception("Kesalahan tak terduga")
    record_error(f"{request.method} {request.scope.get('route').path if request.scope.get('route') else '?'}"[:60], e)
    return JSONResponse({"error": {"code": "server", "message": "Terjadi gangguan di server. Coba lagi sebentar."}}, 500)


for r in (auth, users, family, reminders, emergency, assistant, admin, public):
    app.include_router(r.router, prefix="/api/v1")
