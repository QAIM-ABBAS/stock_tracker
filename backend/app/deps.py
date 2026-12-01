"""Shared FastAPI dependencies and response helpers."""

from __future__ import annotations

from typing import Optional

from fastapi import Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from .db import get_db
from .models import User
from .security import resolve_current_user
from .services.seed import ensure_seeded


def error(status_code: int, message: str) -> JSONResponse:
    """Error payload shape consumed by the UI (``data.error``)."""
    return JSONResponse({"error": message}, status_code=status_code)


def ok(payload: dict, status_code: int = 200) -> JSONResponse:
    return JSONResponse(payload, status_code=status_code)


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> Optional[User]:
    ensure_seeded()
    return resolve_current_user(db, request)


def require_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    user = get_current_user(request, db)
    if user is None:
        # Raised through the dependency; routers translate it into a 401 JSON payload.
        from fastapi import HTTPException

        raise HTTPException(status_code=401, detail="Unauthorized")
    return user


def client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "local"
