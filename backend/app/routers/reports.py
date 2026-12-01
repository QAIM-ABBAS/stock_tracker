"""AI report endpoints: /api/reports (GET list, POST generate)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import User
from ..services.reports_service import generate_report, list_reports

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("")
def get_reports(
    request: Request,
    symbolId: Optional[int] = None,  # noqa: N803 - query param name matches the UI
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    return {"reports": list_reports(db, user.id, symbolId)}


@router.post("")
def create_report(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    body = body or {}
    symbol_id = int(body.get("symbolId") or 0)
    if not symbol_id:
        return error(400, "Missing symbolId")

    report = generate_report(db, user.id, symbol_id)
    if report is None:
        return error(404, "Position not found for this symbol")

    return {"ok": True, "report": report}
