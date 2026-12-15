# Backend

FastAPI app managed with uv (Python 3.15). Runs in Docker on port 8000.

## Structure

- `app/main.py` - FastAPI app. API routes live under `/api`; the static frontend in `static/` is mounted at `/` (mounted last so API routes take precedence)
- `app/auth.py` - hardcoded sign in (`user` / `password`), in-memory sessions keyed by an HTTP-only `session` cookie, and the `current_user` dependency for protected routes
- `static/` - not in the repo; the Docker build copies the Next.js static export (`frontend/out`) here. Mounted with `check_dir=False` so the app and tests run without it
- `tests/` - pytest tests using FastAPI `TestClient`

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/login` - `{username, password}`; sets the session cookie, 401 on wrong credentials
- `POST /api/logout` - ends the session and clears the cookie
- `GET /api/me` - `{username}` of the signed-in user, 401 otherwise

## Tests

With uv installed locally:

```bash
cd backend && uv run pytest --cov=app
```

Without uv, in a container:

```bash
docker run --rm -v "$PWD/backend:/app" -w /app -e UV_PROJECT_ENVIRONMENT=/tmp/venv ghcr.io/astral-sh/uv:python3.15-trixie-slim uv run pytest --cov=app
```
