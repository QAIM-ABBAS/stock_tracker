"""Background scheduler: daily portfolio snapshot per user (APScheduler)."""

from __future__ import annotations

import logging

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select

from .config import settings
from .db import session_scope
from .models import User
from .services.portfolio_service import record_daily_snapshot_for_user

logger = logging.getLogger(__name__)

_scheduler: BackgroundScheduler | None = None


def run_daily_snapshots() -> None:
    """Records one idempotent snapshot row per user/symbol for today."""
    try:
        with session_scope() as db:
            user_ids = [row for row in db.execute(select(User.id)).scalars().all()]
            for user_id in user_ids:
                result = record_daily_snapshot_for_user(db, user_id)
                logger.info(
                    "Snapshot %s for user %s: %s positions",
                    result["snapshotDate"],
                    user_id,
                    result["positionsSnapshotted"],
                )
    except Exception:  # noqa: BLE001 - never kill the scheduler thread
        logger.exception("Daily snapshot job failed")


def start_scheduler() -> BackgroundScheduler | None:
    global _scheduler
    if not settings.enable_scheduler or _scheduler is not None:
        return _scheduler

    _scheduler = BackgroundScheduler(timezone="Asia/Tehran")
    _scheduler.add_job(
        run_daily_snapshots,
        trigger=CronTrigger(
            hour=settings.snapshot_hour,
            minute=settings.snapshot_minute,
            timezone="Asia/Tehran",
        ),
        id="daily-portfolio-snapshot",
        replace_existing=True,
        coalesce=True,
        max_instances=1,
    )
    _scheduler.start()
    logger.info(
        "Scheduler started: daily snapshot at %02d:%02d Asia/Tehran",
        settings.snapshot_hour,
        settings.snapshot_minute,
    )
    return _scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
