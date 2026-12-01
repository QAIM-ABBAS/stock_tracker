"""Authentication endpoints: /api/auth (GET state, POST login/register/logout/...)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request, Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import client_key, error, get_current_user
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
from ..services.seed import DEMO_EMAIL, ensure_seeded

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
    }


def _issue_session(response: Response, user: User) -> dict[str, str]:
    access_token = create_access_token(user)
    refresh_token = create_refresh_token(user)
    set_auth_cookies(response, access_token, refresh_token)
    return {"accessToken": access_token, "refreshToken": refresh_token}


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
            "buyFeePct": str(settings_row.buy_fee_pct),
            "sellFeePct": str(settings_row.sell_fee_pct),
            "sellTaxPct": str(settings_row.sell_tax_pct),
            "showWithFees": settings_row.show_with_fees,
            "language": settings_row.language,
            "theme": settings_row.theme,
            "marketDays": settings_row.market_days,
            "marketOpenTime": settings_row.market_open_time,
            "marketCloseTime": settings_row.market_close_time,
            "snapshotTime": settings_row.snapshot_time,
        },
    }


@router.post("")
def auth_action(
    request: Request,
    response: Response,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
):
    ensure_seeded()
    body = body or {}

    if not check_auth_rate_limit(client_key(request)):
        return error(
            429,
            "تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً کمی صبر کنید. / Too many requests.",
        )

    action = str(body.get("action") or "login")

    if action == "logout":
        clear_auth_cookies(response)
        return {"ok": True, "authenticated": False}

    if action == "demo":
        demo_user = db.execute(select(User).where(User.email == DEMO_EMAIL)).scalars().first()
        if demo_user is None:
            return error(404, "Demo account not found")

        tokens = _issue_session(response, demo_user)
        return {"ok": True, **tokens, "user": _user_payload(demo_user)}

    if action == "register":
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
        db.add(
            UserSettings(
                user_id=new_user.id,
                buy_fee_pct="0.003712",
                sell_fee_pct="0.003800",
                sell_tax_pct="0.005000",
                show_with_fees=False,
                language="fa",
                theme="dark",
            )
        )
        db.commit()
        db.refresh(new_user)

        tokens = _issue_session(response, new_user)
        return {"ok": True, **tokens, "user": _user_payload(new_user)}

    if action == "login":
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

    if action == "refresh":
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

    if action == "change_password":
        user = get_current_user(request, db)
        if user is None:
            return error(401, "Unauthorized")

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

    return error(400, "Unsupported auth action")
