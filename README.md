# Kanban Studio

A small project management app: sign in, manage cards on a Kanban board, and ask an AI assistant in a sidebar to create, edit, move or delete cards for you.

The app itself is not the point. This repository is an experiment in building software with an AI coding agent ([Claude Code](https://claude.com/claude-code)), driven by two plain Markdown files: `AGENTS.md` for standing instructions and `docs/PLAN.md` for the plan. It is "vibe coding" with guardrails: the human describes what they want and reviews the results, the agent writes the code, and a written plan keeps the work on track.

## The experiment

The questions behind it:

- Can a short brief in `AGENTS.md` (requirements, stack, coding standards) keep an agent consistent across a whole project?
- Does asking the agent to write a detailed plan first, and to check it off as it goes, produce better work than ad hoc prompting?
- How far can you get by steering in natural language, without writing the code yourself?

### How it worked

1. **The brief.** The repository started with `AGENTS.md`, which describes the product, the technical decisions (Next.js, FastAPI, SQLite, Docker, OpenRouter) and the coding standards. It also says "identify the root cause before fixing anything" and "keep it simple". Claude Code reads it at the start of every session.
2. **The plan.** The agent reviewed the brief and the existing code, asked about anything unclear, and wrote [docs/PLAN.md](docs/PLAN.md): ten parts, each with substeps, tests and success criteria. The human approved it before any code was written.
3. **Building in parts.** The agent worked through one part at a time and checked off substeps as it finished them. Some parts stopped for human sign-off (the plan itself, and the database design in [docs/DATABASE.md](docs/DATABASE.md)).
4. **Keeping the docs alive.** Each folder has its own `AGENTS.md` (`frontend/`, `backend/`, `scripts/`) that describes the code. The agent updates it in every part, so the next session starts from an accurate picture instead of rereading everything.
5. **Recording what happened.** Each part in the plan ends with a "Result" note: test counts, coverage, decisions made along the way, and bugs found. The plan doubles as a log of the project.

### Observations

- **Plan reviews paid off.** Reviewing the plan before the AI parts surfaced gaps, such as undefined error handling and a live test that would always be skipped. They were fixed on paper before any code was written.
- **Checking assumptions early.** The agent confirmed the model's structured output with the real schema against the live API before building on it.
- **Root-cause fixes.** The "root cause first" rule turned flaky-looking test failures into real fixes. A concurrent sign-in race and a drag and drop collision bug were both reproduced, explained and then fixed, instead of patched with retries.
- **The human still matters.** The human set the direction and approved the plan and the database design. They also caught things the agent did not raise on its own.

## Features

- Accounts: create one or use the demo account `user` / `password`; passwords are hashed and sessions last 30 days
- Several Kanban boards per user: create, rename, switch and delete them; each has five fixed columns that can be renamed
- Cards can be added, edited, deleted and moved with drag and drop, with a priority and a due date (overdue and due today stand out)
- WIP limits per column warn when too much work is in progress
- Focus: one list of what needs you next across all boards (overdue, today, next 7 days, high priority), with one-click done
- Plan with AI: describe a goal ("launch my podcast in 6 weeks") and get a board of ordered tasks with priorities and deadlines
- AI chat sidebar: ask in plain language and the assistant changes the open board (including priorities and due dates, such as "due Friday"), which updates on screen right away
- Everything is persisted in SQLite and runs in a single Docker container

## Tech stack

- **Frontend:** Next.js 16 (static export), React 19, Tailwind CSS 4, dnd-kit
- **Backend:** Python 3.15, FastAPI, SQLite (standard library `sqlite3`), managed with uv
- **AI:** `openai/gpt-oss-120b` through [OpenRouter](https://openrouter.ai), with structured output for board operations
- **Tests:** pytest, Vitest with Testing Library, Playwright

## Run

Requires Docker and a `.env` file in the project root:

```
OPENROUTER_API_KEY=your-key
```

```bash
scripts/start.sh   # Windows: scripts\start.ps1
scripts/stop.sh    # Windows: scripts\stop.ps1
```

Open http://localhost:8000 and create an account, or sign in with `user` / `password`. Data is kept in the `pm-data` Docker volume.

## Tests

```bash
# Backend (live AI tests run only when OPENROUTER_API_KEY is set)
cd backend && uv run pytest --cov=app

# Frontend unit tests
cd frontend && npm run test:unit

# End-to-end: builds the image and runs a separate container with an empty database
cd frontend && npm run test:e2e
```

Without uv installed, see [backend/AGENTS.md](backend/AGENTS.md) for running the backend tests in a container.

## Repository layout

```
AGENTS.md          Brief and coding standards for the agent
docs/PLAN.md       The plan, with checked-off steps and results per part
docs/DATABASE.md   Database schema and design decisions
frontend/          Next.js app (see frontend/AGENTS.md)
backend/           FastAPI app (see backend/AGENTS.md)
scripts/           Start and stop scripts for Mac, Linux and Windows
Dockerfile         Builds the frontend, then the Python image that serves it
```
