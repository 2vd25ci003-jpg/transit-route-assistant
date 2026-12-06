import os
import sys
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# Load backend/.env
load_dotenv(BASE_DIR / ".env")

database_url = os.getenv("DATABASE_URL")

if not database_url:
    print("ERROR: DATABASE_URL is missing.")
    sys.exit(1)

# Use psycopg 3
if database_url.startswith("postgres://"):
    database_url = database_url.replace(
        "postgres://", "postgresql://", 1
    )

if database_url.startswith("postgresql://"):
    database_url = database_url.replace(
        "postgresql://", "postgresql+psycopg://", 1
    )

os.environ["DATABASE_URL"] = database_url

generator_path = ROOT_DIR / "data" / "generate.py"

if not generator_path.exists():
    print("ERROR: data/generate.py not found.")
    sys.exit(1)

print("Connecting to Render PostgreSQL...")
print("Database credentials hidden.")

with open(generator_path, "r", encoding="utf-8") as f:
    code = compile(f.read(), str(generator_path), "exec")

exec(code, {"__name__": "__main__", "__file__": str(generator_path)})