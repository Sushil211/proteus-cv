set shell := ["bash", "-uc"]

backend-dev:
  PYTHONPATH=backend/src uvicorn backend.app_api:app --reload --app-dir .

worker-dev:
  PYTHONPATH=backend/src dramatiq backend.app_worker

test:
  pytest

lint:
  ruff check .
