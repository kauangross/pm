# The Project Management MVP web app

## Business Requirements

This project is building a Project Management App. Key features:
- A user can create an account and sign in
- A user has several Kanban boards, one per project, and can create, rename, switch between and delete them
- The Kanban board has fixed columns that can be renamed
- The cards on the Kanban board can be added, edited, deleted and moved with drag and drop; a card can have a priority and a due date, and a column a WIP limit
- There is an AI chat feature in a sidebar; the AI is able to create / edit / move / delete one or more cards, including their priority and due date
- A Focus view lists what needs attention across all boards (overdue, due today, due in the next 7 days, high priority) and can mark cards done
- The AI can plan a new board from a goal: a title and an ordered list of cards with priorities and due dates up to the goal's deadline

## Limitations

Accounts are username and password only (no email, no password reset). A demo account `user` / `password` is created on startup.

This runs locally (in a docker container)

## Technical Decisions

- NextJS frontend
- Python FastAPI backend, including serving the static NextJS site at /
- Everything packaged into a Docker container
- Use "uv" as the package manager for python in the Docker container
- Use OpenRouter for the AI calls. An OPENROUTER_API_KEY is in .env in the project root
- Use `openai/gpt-oss-120b` as the model
- Use SQLite local database for the database, creating a new db if it doesn't exist
- Start and Stop server scripts for Mac, PC, Linux in scripts/

## Current State

The MVP is complete and is being extended: the app runs in Docker with accounts (hashed passwords, sessions stored in SQLite), several Kanban boards per user, and an AI chat sidebar that creates, edits, moves and deletes cards on the open board. See docs/PLAN.md for how it was built and the decisions made.

Each area has its own AGENTS.md describing the code: `frontend/`, `backend/` and `scripts/`. The database is documented in `docs/DATABASE.md`.

## Color Scheme

Minimal, Apple-inspired: neutral grays with a single blue accent.

- Ink: `#1d1d1f` - text and headings
- Muted: `#6e6e73` - supporting text, labels
- Blue Primary: `#0071e3` (hover `#0077ed`) - buttons, links, focus rings, user chat bubbles
- Surface: `#f5f5f7` - page background
- Line: `#d2d2d7` - hairlines
- Danger: `#e30000` - errors, delete hover, high priority, overdue, over the WIP limit
- Warning: `#c93400` - medium priority, due today

## Coding standards

1. Use latest versions of libraries and idiomatic approaches as of today
2. Keep it simple - NEVER over-engineer, ALWAYS simplify, NO unnecessary defensive programming. No extra features - focus on simplicity.
3. Be concise. Keep README minimal. IMPORTANT: no emojis ever
4. When hitting issues, always identify root cause before trying a fix. Do not guess. Prove with evidence, then fix the root cause.

## Working documentation

All documents for planning and executing this project will be in the docs/ directory.
Please review the docs/PLAN.md document before proceeding.