#!/bin/sh
# Container entrypoint: apply migrations, then serve the API.
set -e

echo "[entrypoint] applying database migrations"
alembic -c backend/alembic.ini upgrade head

echo "[entrypoint] starting uvicorn on :${PORT:-8000}"
exec uvicorn backend.app.main:app \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --proxy-headers \
  --forwarded-allow-ips="*"
