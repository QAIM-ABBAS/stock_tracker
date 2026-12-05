"""FastAPI application entrypoint.

Run from the repository root:

    uvicorn backend.app.main:app --reload --port 8000
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .routers import auth, brokers, health, portfolio, reports, settings as settings_router, snapshots, symbols, transactions
from .scheduler import start_scheduler, stop_scheduler
from .services.seed import ensure_seeded

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.seed_on_startup:
        ensure_seeded()
    start_scheduler()
    yield
    stop_scheduler()


app = FastAPI(
    title="Bourse Portfolio Tracker API",
    description=(
        "TSETMC / Iranian Stock Exchange portfolio tracker: weighted-average positions, "
        "realized & unrealized P/L in Toman, daily snapshots and structured reports."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc: HTTPException):
    """Keep the ``{"error": ...}`` payload shape the UI already expects."""
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc: RequestValidationError):
    return JSONResponse({"error": "Invalid request payload", "detail": exc.errors()}, status_code=422)


for router in (
    auth.router,
    brokers.router,
    portfolio.router,
    transactions.router,
    symbols.router,
    settings_router.router,
    snapshots.router,
    reports.router,
    health.router,
):
    app.include_router(router)


@app.get("/", include_in_schema=False)
def root():
    return {
        "service": "portfolio-tracker-api",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/api/health",
    }
