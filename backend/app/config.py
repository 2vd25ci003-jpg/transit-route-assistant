"""Application configuration loaded from environment / .env file."""

import os
from pathlib import Path

from dotenv import load_dotenv

# Load .env from the backend directory (one level above app/)
_env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_env_path)

DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    "sqlite:///./transit.db",
)

CORS_ORIGINS: list[str] = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
    ).split(",")
    if origin.strip()
]

_IS_PROD: bool = bool(
    os.getenv("RENDER")
    or os.getenv("VERCEL")
    or os.getenv("ENV", "").lower() == "production"
)

ADMIN_API_KEY: str = os.getenv(
    "ADMIN_API_KEY",
    "" if _IS_PROD else "transit-admin-dev-key",
)
