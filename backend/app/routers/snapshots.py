"""Daily snapshot endpoint: /api/snapshots (POST)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import require_user
from ..models import User
from ..services.portfolio_service import (
    get_user_portfolio_state,
    record_daily_snapshot_for_user,
)
from ..utils.format import dec_str

router = APIRouter(prefix="/api/snapshots", tags=["snapshots"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
        "balance": dec_str(user.balance),
    }


@router.post("")
def create_snapshot(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    snapshot_date = None
    if body and body.get("snapshotDate"):
        snapshot_date = str(body["snapshotDate"])

    snapshot_result = record_daily_snapshot_for_user(db, user.id, snapshot_date)
    state = get_user_portfolio_state(db, user.id)

    return {"ok": True, "user": _user_payload(user), "snapshotResult": snapshot_result, **state}
