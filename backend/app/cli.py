"""python -m app.cli init-env | migrate | create-admin EMAIL NAMA"""
import getpass
import secrets
import sys
from pathlib import Path


def init_env():
    from cryptography.fernet import Fernet
    root = Path(__file__).resolve().parents[1]
    target = root / ".env"
    if target.exists():
        print(".env sudah ada, tidak diubah.")
        return
    text = (root / ".env.example").read_text(encoding="utf-8")
    text = text.replace("SECRET_KEY=\n", f"SECRET_KEY={secrets.token_urlsafe(48)}\n").replace("DATA_KEY=\n", f"DATA_KEY={Fernet.generate_key().decode()}\n")
    target.write_text(text, encoding="utf-8")
    print("backend/.env dibuat dengan kunci acak. Jangan dibagikan atau diunggah.")


def migrate():
    """Dijalankan saat build di Vercel. Memakai koneksi langsung, bukan lewat pooler."""
    import os
    if direct := os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("POSTGRES_URL_NON_POOLING"):
        os.environ["DATABASE_URL"] = direct
    if not os.environ.get("DATABASE_URL"):
        sys.exit("DATABASE_URL belum ada. Hubungkan database Neon ke proyek ini di menu Storage, lalu Redeploy.")
    if len(os.environ.get("SECRET_KEY", "")) < 32:
        sys.exit("SECRET_KEY belum diisi atau kurang dari 32 karakter. Isi di Settings, Environment Variables.")
    from alembic.config import Config

    from alembic import command
    command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
    print("Skema database sudah terbaru.")


def create_admin(email: str, name: str):
    from sqlalchemy import select

    from .api.auth import new_user
    from .core.db import SessionLocal
    from .core.security import now
    from .models import User
    password = getpass.getpass("Kata sandi admin (min. 12 karakter): ")
    if len(password) < 12:
        sys.exit("Terlalu pendek.")
    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.email == email.lower())):
            sys.exit("Email sudah terdaftar.")
        new_user(db, "admin", name, email.lower(), password).email_verified_at = now()
        db.commit()
    print("Admin dibuat. Masuk, lalu aktifkan verifikasi dua langkah di Pengaturan.")


if __name__ == "__main__":
    if sys.argv[1:2] == ["init-env"]:
        init_env()
    elif sys.argv[1:2] == ["migrate"]:
        migrate()
    elif sys.argv[1:2] == ["create-admin"] and len(sys.argv) > 3:
        create_admin(sys.argv[2], " ".join(sys.argv[3:]))
    else:
        sys.exit(__doc__)
