"""Authentication endpoints: /api/auth (state + register/login/logout/...)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request, Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import client_key, error, get_current_user, require_user
from ..models import User, UserSettings
from ..security import (
    check_auth_rate_limit,
    clear_auth_cookies,
    create_access_token,
    create_refresh_token,
    get_or_create_user_settings,
    hash_password,
    set_auth_cookies,
    verify_jwt_token,
    verify_password,
)
from ..utils.format import dec_str

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
        "balance": dec_str(user.balance),
    }


def _issue_session(response: Response, user: User) -> dict[str, str]:
    access_token = create_access_token(user)
    refresh_token = create_refresh_token(user)
    set_auth_cookies(response, access_token, refresh_token)
    return {"accessToken": access_token, "refreshToken": refresh_token}


def _rate_limit_response(request: Request):
    if check_auth_rate_limit(client_key(request)):
        return None
    return error(
        429,
        "تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً کمی صبر کنید. / Too many requests.",
    )


@router.get("")
def auth_state(
    request: Request,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_current_user),
):
    if user is None:
        return {"authenticated": False, "user": None}

    settings_row = get_or_create_user_settings(db, user.id)
    return {
        "authenticated": True,
        "user": _user_payload(user),
        "settings": {
            "language": settings_row.language,
            "theme": settings_row.theme,
            "marketDays": settings_row.market_days,
            "marketOpenTime": settings_row.market_open_time,
            "marketCloseTime": settings_row.market_close_time,
        },
    }


@router.post("/register")
def register(
    request: Request,
    response: Response,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
):
    body = body or {}
    limited = _rate_limit_response(request)
    if limited is not None:
        return limited

    email = str(body.get("email") or "").strip().lower()
    username = str(body.get("username") or "").strip().lower()
    full_name = str(body.get("fullName") or username or "کاربر بورس").strip()
    password = str(body.get("password") or "")

    if not email or not username or len(password) < 6:
        return error(
            400,
            "ایمیل، نام کاربری و رمز عبور (حداقل ۶ کاراکتر) الزامی است. / "
            "Email, username, and password (min 6 chars) are required.",
        )

    existing = (
        db.execute(
            select(User)
            .where(or_(User.email == email, User.username == username))
            .limit(1)
        )
        .scalars()
        .first()
    )
    if existing is not None:
        return error(
            409,
            "این ایمیل یا نام کاربری قبلاً ثبت شده است. / "
            "Email or username already exists.",
        )

    new_user = User(
        email=email,
        username=username,
        full_name=full_name,
        password_hash=hash_password(password),
    )
    db.add(new_user)
    db.flush()
    db.add(UserSettings(user_id=new_user.id, language="fa", theme="dark"))
    db.commit()
    db.refresh(new_user)

    tokens = _issue_session(response, new_user)
    return {"ok": True, **tokens, "user": _user_payload(new_user)}


@router.post("/login")
def login(
    request: Request,
    response: Response,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
):
    body = body or {}
    limited = _rate_limit_response(request)
    if limited is not None:
        return limited

    identifier = str(body.get("identifier") or body.get("email") or "").strip().lower()
    password = str(body.get("password") or "")

    found = (
        db.execute(
            select(User)
            .where(or_(User.email == identifier, User.username == identifier))
            .limit(1)
        )
        .scalars()
        .first()
    )
    if found is None or not verify_password(password, found.password_hash):
        return error(
            401, "نام کاربری یا رمز عبور اشتباه است. / Invalid credentials."
        )

    tokens = _issue_session(response, found)
    return {"ok": True, **tokens, "user": _user_payload(found)}


@router.post("/logout")
def logout(request: Request, response: Response):
    limited = _rate_limit_response(request)
    if limited is not None:
        return limited

    clear_auth_cookies(response)
    return {"ok": True, "authenticated": False}


@router.post("/refresh")
def refresh(
    request: Request,
    response: Response,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
):
    body = body or {}
    limited = _rate_limit_response(request)
    if limited is not None:
        return limited

    token = str(body.get("refreshToken") or request.cookies.get("pt_refresh_token") or "")
    verified = verify_jwt_token(token)
    if verified is None or verified.type != "refresh":
        return error(401, "Invalid refresh token")

    user = db.execute(select(User).where(User.id == verified.user_id)).scalars().first()
    if user is None:
        return error(401, "Invalid refresh token")

    access_token = create_access_token(user)
    response.set_cookie(
        settings.access_cookie,
        access_token,
        max_age=settings.access_token_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        path="/",
        samesite="lax",
    )
    return {"ok": True, "accessToken": access_token}


@router.post("/change-password")
def change_password(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    body = body or {}
    limited = _rate_limit_response(request)
    if limited is not None:
        return limited

    current_password = str(body.get("currentPassword") or "")
    new_password = str(body.get("newPassword") or "")
    if len(new_password) < 6:
        return error(
            400, "رمز عبور جدید باید حداقل ۶ کاراکتر باشد. / Password min 6 chars."
        )
    if not verify_password(current_password, user.password_hash):
        return error(
            400, "رمز عبور فعلی اشتباه است. / Current password incorrect."
        )

    user.password_hash = hash_password(new_password)
    db.commit()
    return {"ok": True}
