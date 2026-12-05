"""JWT, password hashing, rate limiting and session-cookie helpers.

Port of ``frontend/src/lib/auth.ts``. Tokens and cookie names are byte-compatible with
the values the existing Next.js deployment issued, so sessions survive the migration.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
from fastapi import Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import Broker, User, UserSettings

JWT_ALGORITHM = "HS256"
_BCRYPT_MAX_BYTES = 72  # bcryptjs truncates silently; match that behaviour

_rate_lock = threading.Lock()
_auth_attempts: dict[str, list[float]] = {}


@dataclass(frozen=True)
class JwtUserPayload:
    user_id: int
    email: str
    username: str
    type: str  # "access" | "refresh"


# --------------------------------------------------------------------- passwords
def _password_bytes(password: str) -> bytes:
    return password.encode("utf-8")[:_BCRYPT_MAX_BYTES]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_password_bytes(password), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_password_bytes(password), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


# ------------------------------------------------------------------------- tokens
def _create_token(payload: JwtUserPayload, ttl_seconds: int) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "userId": payload.user_id,
        "email": payload.email,
        "username": payload.username,
        "type": payload.type,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl_seconds)).timestamp()),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=JWT_ALGORITHM)


def create_access_token(user: User) -> str:
    return _create_token(
        JwtUserPayload(user.id, user.email, user.username, "access"),
        settings.access_token_ttl_seconds,
    )


def create_refresh_token(user: User) -> str:
    return _create_token(
        JwtUserPayload(user.id, user.email, user.username, "refresh"),
        settings.refresh_token_ttl_seconds,
    )


def verify_jwt_token(token: str) -> Optional[JwtUserPayload]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None

    user_id = payload.get("userId")
    if not isinstance(user_id, int):
        return None

    return JwtUserPayload(
        user_id=user_id,
        email=str(payload.get("email") or ""),
        username=str(payload.get("username") or ""),
        type="refresh" if payload.get("type") == "refresh" else "access",
    )


# ------------------------------------------------------------------- rate limit
def check_auth_rate_limit(key: str, max_attempts: int = 20, window_ms: int = 60_000) -> bool:
    now_ms = time.time() * 1000
    with _rate_lock:
        timestamps = [t for t in _auth_attempts.get(key, []) if now_ms - t < window_ms]
        if len(timestamps) >= max_attempts:
            _auth_attempts[key] = timestamps
            return False
        timestamps.append(now_ms)
        _auth_attempts[key] = timestamps
        return True


# ----------------------------------------------------------------------- cookies
def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    response.set_cookie(
        settings.access_cookie,
        access_token,
        max_age=settings.access_token_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        path="/",
        samesite="lax",
    )
    response.set_cookie(
        settings.refresh_cookie,
        refresh_token,
        max_age=settings.refresh_token_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        path="/",
        samesite="lax",
    )
    response.delete_cookie(settings.logged_out_cookie, path="/", secure=settings.cookie_secure)


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(settings.access_cookie, path="/", secure=settings.cookie_secure)
    response.delete_cookie(settings.refresh_cookie, path="/", secure=settings.cookie_secure)
    response.set_cookie(
        settings.logged_out_cookie,
        "1",
        max_age=settings.logged_out_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        path="/",
        samesite="lax",
    )


# ------------------------------------------------------------------------ lookup
def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
    return db.execute(select(User).where(User.id == user_id)).scalars().first()


def get_or_create_user_settings(db: Session, user_id: int) -> UserSettings:
    existing = (
        db.execute(select(UserSettings).where(UserSettings.user_id == user_id))
        .scalars()
        .first()
    )
    if existing:
        return existing

    created = UserSettings(
        user_id=user_id,
        buy_fee_pct="0.003712",
        sell_fee_pct="0.003800",
        sell_tax_pct="0.005000",
        show_with_fees=False,
        language="fa",
        theme="dark",
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created


def get_or_create_cash_account(db: Session, user_id: int):
    """Returns the user's cash account row, creating it with a zero balance if missing."""
    from .models import CashAccount

    existing = (
        db.execute(select(CashAccount).where(CashAccount.user_id == user_id))
        .scalars()
        .first()
    )
    if existing:
        return existing

    created = CashAccount(user_id=user_id, balance_toman="0")
    db.add(created)
    db.commit()
    db.refresh(created)
    return created


def get_or_create_default_broker(db: Session, user_id: int) -> Broker:
    """Returns the user's default broker, creating one with standard Iranian fees if missing."""
    existing = (
        db.execute(
            select(Broker).where(Broker.user_id == user_id, Broker.is_default == True)  # noqa: E712
        )
        .scalars()
        .first()
    )
    if existing:
        return existing

    # If user has any broker but no default, make the first one the default.
    first_broker = (
        db.execute(select(Broker).where(Broker.user_id == user_id).order_by(Broker.id.asc()))
        .scalars()
        .first()
    )
    if first_broker:
        first_broker.is_default = True
        db.add(first_broker)
        db.commit()
        db.refresh(first_broker)
        return first_broker

    created = Broker(
        user_id=user_id,
        name="بورسرا",
        buy_fee_pct="0.003712",
        sell_fee_pct="0.003800",
        sell_tax_pct="0.005000",
        is_default=True,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created


def resolve_current_user(db: Session, request: Request) -> Optional[User]:
    """Bearer header -> access cookie -> refresh cookie -> logged-out -> demo user."""
    auth_header = request.headers.get("authorization") or ""
    if auth_header.lower().startswith("bearer "):
        verified = verify_jwt_token(auth_header[7:].strip())
        if verified:
            user = get_user_by_id(db, verified.user_id)
            if user:
                return user

    access_token = request.cookies.get(settings.access_cookie)
    if access_token:
        verified = verify_jwt_token(access_token)
        if verified:
            user = get_user_by_id(db, verified.user_id)
            if user:
                return user

    refresh_token = request.cookies.get(settings.refresh_cookie)
    if refresh_token:
        verified = verify_jwt_token(refresh_token)
        if verified and verified.type == "refresh":
            user = get_user_by_id(db, verified.user_id)
            if user:
                return user

    if request.cookies.get(settings.logged_out_cookie) == "1":
        return None

    # Default to the seeded demo account for the instant first-load experience.
    return db.execute(select(User).where(User.email == "demo@bazar.ir")).scalars().first()
