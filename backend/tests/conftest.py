"""Shared pytest fixtures.

The full API is exercised against an in-memory SQLite database with the same schema and
seed data as PostgreSQL, so the test suite needs no running database.
"""

from __future__ import annotations

import os
import sys
from contextlib import contextmanager
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

# Configure the app before it is imported for the first time.
os.environ["SEED_ON_STARTUP"] = "0"
os.environ["ENABLE_SCHEDULER"] = "0"
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from backend.app.models.models import Base  # noqa: E402
from backend.app.services import seed as seed_module  # noqa: E402


@pytest.fixture()
def client(monkeypatch):
    """A fresh seeded database plus an authenticated-less API client per test."""
    engine = create_engine(
        "sqlite+pysqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)

    @contextmanager
    def test_session_scope():
        db = Session()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    # Route the seed module's standalone sessions at the test database.
    monkeypatch.setattr(seed_module, "session_scope", test_session_scope)
    seed_module.reset_seed_state()

    with Session() as db:
        seed_module.run_seed(db)

    from backend.app.db import get_db
    from backend.app.main import app

    def override_get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            test_client.session_factory = Session  # type: ignore[attr-defined]
            yield test_client
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
