FROM python:3.12-slim

# uv for fast, reproducible installs
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /app
COPY pyproject.toml uv.lock* ./
RUN uv sync --no-install-project

COPY app ./app
COPY reference_lib ./reference_lib
COPY data/registry ./data/registry
COPY data/stat_model.json ./data/stat_model.json

ENV PATH="/app/.venv/bin:$PATH"
EXPOSE 8000
# Stateless workers use all cores in a container; horizontal replicas scale further.
# WEB_CONCURRENCY tunes workers per container (default 2). Shell form for env expansion.
CMD uvicorn app.api:app --host 0.0.0.0 --port 8000 --workers ${WEB_CONCURRENCY:-2}
