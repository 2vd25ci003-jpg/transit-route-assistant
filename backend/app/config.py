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

ADMIN_API_KEY: str = os.getenv("ADMIN_KEY") or os.getenv(
    "ADMIN_API_KEY",
    "" if _IS_PROD else "transit-admin-dev-key",
)

# ---------------------------------------------------------------------------
# UPI QR Payment Settings (college demo: owner UPI + manual verification)
# ---------------------------------------------------------------------------

MERCHANT_UPI_ID: str = os.getenv("MERCHANT_UPI_ID", "").strip()
MERCHANT_NAME: str = os.getenv("MERCHANT_NAME", "TransitAI Demo").strip() or "TransitAI Demo"
QR_SIGNING_KEY: str = os.getenv(
    "QR_SIGNING_KEY",
    "" if _IS_PROD else "transit-qr-dev-signing-key",
)
MAX_PAYMENT_AMOUNT: int = max(1, int(os.getenv("MAX_PAYMENT_AMOUNT", "50")))

_RAW_PAYMENT_MODE: str = os.getenv("PAYMENT_MODE", "").strip().lower()
if _RAW_PAYMENT_MODE == "upi_qr" and MERCHANT_UPI_ID:
    PAYMENT_MODE: str = "upi_qr"
else:
    PAYMENT_MODE = "demo"


def mask_upi_id(vpa: str) -> str:
    """Return a masked UPI ID (e.g. 'ab***@okicici') safe for UI and logs."""
    if not vpa or "@" not in vpa:
        return "Not configured"
    user, handle = vpa.split("@", 1)
    prefix = user[:2] if len(user) >= 2 else user[:1]
    return f"{prefix}***@{handle}"


# ---------------------------------------------------------------------------
# Fare Engine Configuration (single source of truth)
# ---------------------------------------------------------------------------

RATE_PER_KM: float = max(1.0, float(os.getenv("RATE_PER_KM", "5")))
MIN_FARE: int = max(1, int(os.getenv("MIN_FARE", "5")))
MAX_FARE: int = max(MIN_FARE, int(os.getenv("MAX_FARE", "500")))
ROUNDING_STEP: int = 1  # nearest Rs 1

CATEGORY_DISCOUNTS: dict[str, float] = {
    "general": 0.0,
    "student": 0.50,
    "senior": 0.25,
    "differently_abled": 0.50,
}

DEMO_CHARGE_ENABLED: bool = (
    os.getenv("DEMO_CHARGE_ENABLED", "true").strip().lower()
    in ("1", "true", "yes", "on")
)
DEMO_CHARGE_AMOUNT: int = max(1, int(os.getenv("DEMO_CHARGE_AMOUNT", "1")))
