"""Application configuration loaded from environment variables (and an optional .env file)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

try:  # pragma: no cover - dotenv is an optional convenience
    from dotenv import load_dotenv
except Exception:  # pragma: no cover
    load_dotenv = None  # type: ignore[assignment]


REPO_ROOT = Path(__file__).resolve().parents[2]

if load_dotenv is not None:
    for candidate in (REPO_ROOT / ".env", REPO_ROOT / "backend" / ".env"):
        if candidate.is_file():
            load_dotenv(candidate, override=False)


def _csv_env(name: str, default: str) -> tuple[str, ...]:
    raw = os.environ.get(name, default)
    return tuple(item.strip() for item in raw.split(",") if item.strip())


def _flag_env(name: str, default: str = "1") -> bool:
    return os.environ.get(name, default).strip().lower() not in {"0", "false", "no", "off", ""}


@dataclass(frozen=True)
class Settings:
    """Runtime settings. Everything has a local-development default."""

    database_url: str = os.environ.get(
        "DATABASE_URL",
        "postgresql+psycopg://postgres:postgres@localhost:5432/app_db",
    )
    jwt_secret: str = os.environ.get(
        "JWT_SECRET", "tsetmc-portfolio-tracker-jwt-secret-key-2025-iran-bourse"
    )
    anthropic_api_key: str = os.environ.get("ANTHROPIC_API_KEY", "").strip()

    cors_origins: tuple[str, ...] = _csv_env(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://127.0.0.1:4173",
    )

    snapshot_hour: int = int(os.environ.get("SNAPSHOT_HOUR", "13"))
    snapshot_minute: int = int(os.environ.get("SNAPSHOT_MINUTE", "0"))
    enable_scheduler: bool = _flag_env("ENABLE_SCHEDULER")

    # On first run (empty symbols table) fetch the full TSETMC instrument list
    # once so symbol search works locally. Disable with SEED_SYMBOLS=0.
    seed_symbols: bool = _flag_env("SEED_SYMBOLS")

    # Off by default so plain-http development keeps working; turn it on in
    # production, where the host nginx terminates TLS.
    cookie_secure: bool = _flag_env("COOKIE_SECURE", "0")

    # Cookie names must match what the browser already holds.
    access_cookie: str = "pt_access_token"
    refresh_cookie: str = "pt_refresh_token"
    logged_out_cookie: str = "pt_logged_out"

    access_token_ttl_seconds: int = 60 * 60 * 2
    refresh_token_ttl_seconds: int = 60 * 60 * 24 * 7
    logged_out_ttl_seconds: int = 60 * 60 * 24 * 30


settings = Settings()
