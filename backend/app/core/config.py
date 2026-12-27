from functools import lru_cache
from pathlib import Path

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
