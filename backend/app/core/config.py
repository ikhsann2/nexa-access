import base64
import hashlib
import hmac
import os
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote, urlsplit

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / "backend" / ".env", extra="ignore")

    environment: str = "development"  # development | test | production
    database_url: str = "postgresql+psycopg://nexa:nexa@localhost:5432/nexa"
    secret_key: str = ""
    data_key: str = ""  # kunci Fernet untuk kolom terenkripsi
    web_url: str = "http://localhost:3000"
    public_api_url: str = "http://localhost:8000"
    run_worker: bool = True
    # Hosting serverless (Vercel): tanpa proses latar. Pekerjaan dijalankan saat ada permintaan.
    serverless: bool = False

    access_minutes: int = 15
    refresh_days: int = 30

    # AI: none | anthropic | openai (juga untuk server yang kompatibel, misalnya Ollama)
    llm_provider: str = "none"
    llm_model: str = ""
    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_timeout: float = 25
    stt_model: str = ""  # contoh: whisper-1, memakai llm_base_url dan llm_api_key

    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""

    expo_push: bool = True
    safety_monitoring: bool = True
    sos_escalation_seconds: int = 60
    sos_max_level: int = 3
    rate_limit: bool = True

    @model_validator(mode="before")
    @classmethod
    def from_vercel(cls, values: dict):
        """Mengisi pengaturan dari variabel yang disediakan Vercel dan Neon, agar pemilik cukup mengisi sedikit."""
        env = os.environ
        if not env.get("VERCEL"):
            return values
        values = {**values, "serverless": True, "run_worker": False}
        values.setdefault("environment", "production")
        host = env.get("VERCEL_PROJECT_PRODUCTION_URL") if env.get("VERCEL_ENV") == "production" else env.get("VERCEL_URL")
        for key in ("web_url", "public_api_url"):
            values.setdefault(key, f"https://{host}")
        if env.get("GEMINI_API_KEY") and values.get("llm_provider", "none") == "none":
            values |= {"llm_provider": "openai", "llm_api_key": env["GEMINI_API_KEY"], "llm_model": env.get("GEMINI_MODEL") or "gemini-3.1-flash-lite", "llm_base_url": "https://generativelanguage.googleapis.com/v1beta/openai"}
        # Tanpa SECRET_KEY, kunci diturunkan dari kata sandi database yang acak. Data tetap tidak terbaca dari salinan database saja.
        # Sebelum mengganti kata sandi database, isi SECRET_KEY dan DATA_KEY dulu. Lihat docs/PANDUAN.md.
        if not values.get("secret_key") and len(password := urlsplit(values.get("database_url", "")).password or "") >= 12:
            values["secret_key"] = hmac.new(unquote(password).encode(), b"nexa-secret", hashlib.sha256).hexdigest()
        # DATA_KEY diturunkan dari SECRET_KEY bila tidak diisi. Keduanya tidak boleh diganti setelah ada data.
        if values.get("secret_key") and not values.get("data_key"):
            values["data_key"] = base64.urlsafe_b64encode(hashlib.sha256(b"nexa-data:" + values["secret_key"].encode()).digest()).decode()
        return values

    @model_validator(mode="after")
    def driver(self):
        self.database_url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", self.database_url)
        return self

    @property
    def dev(self) -> bool:
        return self.environment != "production"

    @property
    def llm_ready(self) -> bool:
        if self.llm_provider == "anthropic":
            return bool(self.llm_api_key and self.llm_model)
        return self.llm_provider == "openai" and bool(self.llm_model)

    @property
    def sms_ready(self) -> bool:
        return bool(self.twilio_account_sid and self.twilio_auth_token and self.twilio_from)

    @property
    def email_ready(self) -> bool:
        return bool(self.smtp_host and self.smtp_from)

    @model_validator(mode="after")
    def check_secrets(self):
        if len(self.secret_key) < 32 or not self.data_key:
            raise ValueError("SECRET_KEY (min. 32 karakter) dan DATA_KEY wajib diisi. Jalankan: python -m app.cli init-env")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
