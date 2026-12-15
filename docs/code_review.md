# Code review

Review of the whole repository on 2026-12-15, at commit `1c92e77` (MVP complete).

## Status

High and Medium findings (1 to 5) were fixed on 2026-12-15; see the last section of `docs/PLAN.md`. Low findings (6 to 14) are open.

## Summary

The code is small, readable and close to the brief: thin routes over one database module, one board shape shared by every response, and tests that go through public interfaces. All checks pass. The main risk is a database race that can corrupt card order when two writes overlap. The other findings are about failures being silent in the UI, validation that the AI path skips, and the app being reachable from the local network.

## Checks run

- Backend: 33 passed (including 2 live OpenRouter tests), 99% coverage
- Frontend unit: 14 passed, 88% coverage
- End-to-end: 6 passed against a fresh container
- `npm run lint` and `npx tsc --noEmit`: clean
- `scripts/start.sh` / `scripts/stop.sh`: app starts, `/api/health` and `/` respond, container removed

## Findings

### High

**1. Concurrent writes can give two cards the same position** - `backend/app/db.py:49-59`, `create_card` (163), `move_card` (181), `delete_card` (201)

`connect()` uses Python's default (legacy) transaction control, which only opens a transaction before the first INSERT, UPDATE or DELETE. The reads that decide positions (`_get_card`, the `COUNT(*)` in `create_card` and `move_card`) run before that, outside any transaction, so another request can commit in between. The SQLite write lock that fixed `ensure_user` does not help here, because these functions read first.

Evidence: reproduced on Python 3.15 in the uv container with two connections. Request A reads the column count (`in_transaction` is `False`), request B creates a card and commits, then A inserts. Result: `[('B', 0), ('A', 0)]`, two cards at position 0. Overlapping requests are possible from two quick drags, a drag during a chat request, or two tabs. Once positions repeat, moves and deletes shift the wrong cards.

Action:
- In `connect()`, open the connection with `isolation_level=None` and run `BEGIN IMMEDIATE` before yielding, then commit or roll back. Every unit of work then holds the write lock from its first read, and the second request waits (up to the default 5 s timeout) instead of reading stale data.
- Add a regression test that runs two overlapping `create_card` calls from two connections and checks positions stay contiguous (it should fail before the fix, as with the `ensure_user` fix).
- Update `docs/DATABASE.md` (Ordering) to say writes take the lock up front.

### Medium

**2. Failed board requests are silent and an optimistic drag is never reverted** - `frontend/src/components/KanbanBoard.tsx:47, 70-87`

Every handler is `api.x(...).then(setBoard)` with no error handling. A drag sets the new board right away; if the save fails (500, network error, server stopped), the card stays in its new place on screen while the database has the old order, until the next reload. Add, edit, rename and delete failures do nothing visible. Each failure is also an unhandled promise rejection.

Action: on any failed board request, reload the board from the server (`.catch(() => api.getBoard().then(setBoard))` in one shared helper) and show a short error line in the header. Add one unit test where `moveCard` fails and the board returns to the server state.

**3. The app is reachable from the local network** - `scripts/start.sh:7`, `scripts/start.ps1:6`

`-p 8000:8000` binds to all interfaces. With the hardcoded `user` / `password`, anyone on the same network (office, cafe Wi-Fi) can sign in, change the board and spend OpenRouter credits through the chat.

Action: publish on localhost only, `-p 127.0.0.1:8000:8000`, in both start scripts.

**4. The AI path skips the validation the API applies** - `backend/app/ai.py:27-50`, `backend/app/chat.py:24-37`, `backend/app/board.py:14-15`

The API rejects an empty card title (`Field(min_length=1)`), but `CreateCard` and `UpdateCard` from the model accept any string and go straight to `db.create_card` / `db.update_card`, so the model can create or blank out a card title. Separately, `ColumnUpdate.title` has no minimum, so `PATCH /api/columns/{id}` accepts an empty title (the UI prevents it, the API does not).

Action: put the rule where both paths meet. Either check titles in `db.create_card`, `db.update_card` and `db.rename_column` (raise 422), or add the same `Field(min_length=1)` to `ColumnUpdate` and to the AI operation models and confirm the structured output schema still works against the live API. Add a chat test with an empty-title operation.

**5. Cards cannot be moved with the keyboard** - `frontend/src/components/KanbanBoard.tsx:40-44`

Only `PointerSensor` is registered. Cards get `role="button"` and `tabIndex=0` from `useSortable`, so keyboard users can focus a card but Space and the arrow keys do nothing.

Action: add `useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })` and an e2e or unit test that moves a card with the keyboard.

### Low

**6. Responses can arrive out of order and overwrite a newer board** - `KanbanBoard.tsx:70-87`, `ChatSidebar.tsx:44`

Each response replaces the whole board. If a slow request (a chat reply, or a move) finishes after a newer one, the screen shows the older board until the next change. Finding 1 keeps the database right; this is only what is on screen. Action: ignore responses from requests older than the latest one (a counter in `KanbanBoard`), or accept it for the MVP and note it.

Decision: accepted for the MVP, not changed. Every unit of work holds the write lock, so the board in a response is the state at its commit, and a response that finishes later is normally the newer one. Ignoring responses from requests that started earlier would be wrong: a chat request starts first, a card move made while the model thinks commits before it, and the chat response, which has both changes, would be dropped. The only remaining gap is a response sent out of commit order in the moment between commit and send; closing it needs a board revision from the backend, which is more than the MVP needs.

**7. Some AI failures return 500 instead of 502** - `backend/app/ai.py:61, 85`, `backend/app/chat.py:50`

A missing `OPENROUTER_API_KEY` raises `KeyError` in `client()`, and a model refusal leaves `message.parsed` as `None`, which then fails on `result.operations`. Both escape the `except (OpenAIError, ValidationError)` and return 500. Action: treat a `None` result as a failure in `plan_changes`, and read the key with `os.environ.get` so the error surfaces as an `OpenAIError`; add a test for the refusal case.

**8. Column title input does not follow the board** - `frontend/src/components/KanbanColumn.tsx:27`

`useState(column.title)` is only read on mount. After a failed rename the input keeps the unsaved title. Action: reset the input from `column.title` when the board changes (for example `key={column.title}` on the input, or derive the draft only while editing).

**9. Network errors on load or sign in leave the user stuck** - `frontend/src/components/App.tsx:13`, `LoginForm.tsx:16`

If `/api/me` cannot be reached the page stays blank, and a network error on sign in throws instead of showing a message. Action: treat a rejected `getMe` as signed out, and show the error line when `login` throws.

**10. Chat input size is unbounded** - `backend/app/chat.py:19-21`

`message` and `history` have no size limit, and the frontend sends the whole conversation every time, so a long session grows cost and latency without bound. Action: send only the last N messages from the frontend (for example 20) and set a `max_length` on `message`.

**11. Sessions never expire** - `backend/app/auth.py:14`

Every sign in adds a token to the in-memory dict and only Log out removes it. Fine for the MVP; when real sign in is built, store sessions with an expiry.

**12. Frontend dependencies are behind** - `frontend/package.json`

The coding standard asks for the latest versions. `npm outdated` shows patch and minor updates (Next.js 16.1.6 to 16.5.1, React 19.2.3 to 19.3.1, Tailwind 4.1 to 4.3, Playwright 1.58 to 1.66) and major ones (Vitest 3 to 5, ESLint 9 to 10, TypeScript 5 to 7, jsdom 27 to 31, `@vitejs/plugin-react` 5 to 6, `@testing-library/jest-dom` 6 to 8). `@types/node` is on 20 while the Docker build uses Node 26. Backend packages are current. Action: apply the minor updates first and run all tests, then take the majors one at a time.

**13. Docker image details** - `Dockerfile`, `.dockerignore`

`ghcr.io/astral-sh/uv:latest` is not pinned, so builds are not reproducible; the app runs as root; `frontend/coverage/` is sent in the build context. Action: pin the uv image tag, add a non-root `USER`, add `**/coverage` to `.dockerignore`.

**14. Small cleanups**

- `ai.complete()` (`backend/app/ai.py:64`) is only used by the live connectivity test; remove it and its test, or keep it knowingly as a connectivity check.
- `frontend/README.md` says `npm run dev`, but without a proxy the API calls fail; say the app runs through Docker.

## What is working well

- One board shape for every response keeps the frontend simple, and the prefixed ids are a clean answer to the drag and drop id clash.
- Ownership is enforced in one place (every query joins to the board), and the parametrized 401 and 404 tests cover every route.
- The model call runs outside the database transaction and all operations are applied in one transaction, so a bad id rolls everything back.
- `docs/PLAN.md` and the per-folder `AGENTS.md` files match the code.

## Action list

In suggested order:

- [x] 1. Take the write lock at the start of every database unit of work, with a regression test (High)
- [x] 3. Bind the container port to 127.0.0.1 in both start scripts (Medium, one line each)
- [x] 2. Reload the board and show an error when a board request fails (Medium)
- [x] 4. Validate titles the same way for API and AI operations; reject empty column titles (Medium)
- [x] 5. Add keyboard drag and drop (Medium)
- [x] 7. Return 502 for a missing key or a model refusal (Low)
- [x] 8, 9. Column title sync; handle network errors on load and sign in (Low)
- [x] 6. Stale responses: accepted for the MVP, see the decision under finding 6
- [x] 10. Cap chat history (Low)
- [x] 12. Update frontend dependencies: all minors; majors @types/node 26, Vitest 5, jest-dom 8, plugin-react 6, jsdom 31, TypeScript 6.0. Held back: ESLint 10 (plugins in eslint-config-next declare ESLint 9 at most) and TypeScript 7 (typescript-eslint supports below 6.1) (Low)
- [x] 13. Pin the uv image, non-root user, `.dockerignore` (Low)
- [x] 14. Small cleanups: `ai.complete()` removed; `frontend/README.md` says to run the app through Docker (Low)
- [ ] 11. Session expiry, when real sign in is built (later)
