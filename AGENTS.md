# AGENTS.md

## Cursor Cloud specific instructions

This product is split across **two repositories** that must both run for an end-to-end demo:

| Service | Repo | Location on VM | Dev command | URL |
| --- | --- | --- | --- | --- |
| Frontend (`email-ui`, this repo) | `let-userName-Brian/email-ui` | `/workspace` | `npm run dev` | http://localhost:5173 |
| Backend (`email-api`) | `let-userName-Brian/email-api` | `~/email-api` | `source .venv/bin/activate && uvicorn app.main:app --reload --port 8000` | http://localhost:8000 |

The backend is a companion repo (FastAPI + SQLite). It is cloned to `~/email-api`
by the startup update script; its Python deps live in a `virtualenv` at
`~/email-api/.venv` (the system Python has no working `ensurepip`, so `python -m venv`
fails — use `virtualenv`, which the update script handles).

### Running / building
- Frontend scripts are in `package.json`: `dev` (Vite dev server), `build`
  (`tsc --noEmit` typecheck + `vite build`), `preview`. There is **no linter and
  no test framework** configured in this repo.
- Backend run command is in its `README.md`. Health check: `GET /api/health`.
  Interactive API docs: http://localhost:8000/docs. SQLite file is created at
  `~/email-api/demo.db` (relative to the uvicorn working directory).

### Wiring
- The frontend reads `VITE_API_BASE_URL` from `/workspace/.env` and defaults to
  `http://localhost:8000` if unset.
- **CORS gotcha:** the backend only allows the origin `http://localhost:5173`
  (and `127.0.0.1:5173`). The frontend MUST run on port **5173**. If 5173 is
  already taken, Vite silently falls back to 5174, whose requests the backend
  will reject — free port 5173 first (kill the stale PID) rather than accepting
  the fallback.

### Credential-dependent features (expected limitations without secrets)
- Microsoft Graph (`AZURE_*`/`GRAPH_*`) and the LLM gateways (`OWUI_*`/`LITELLM_*`)
  are **not** configured by default (blank in `~/email-api/.env`).
- Consequently **mailbox preload** and **dry-run** fail (a red "Failed to fetch"
  banner appears — the preload 500 bypasses CORS headers, so the browser reports
  it as a fetch failure). This is expected. **Login, the template gallery, the
  flow builder, and flow CRUD all work fully without any credentials.**
- To enable preload/dry-run, fill `AZURE_*`/`GRAPH_*`/`OWUI_*`/`LITELLM_*` in
  `~/email-api/.env` and restart uvicorn.

### Onboarding gotcha (bypassing the "Connect your inbox" gate without Graph)
- The app blocks on the user having at least one linked, **integrated** mailbox.
  Linking one through the UI emails a verification code via Graph, so it cannot
  be done without Graph credentials. For local testing, seed an integrated
  mailbox + user link directly into the SQLite DB, e.g. from `~/email-api`:

  ```python
  # run with: ~/email-api/.venv/bin/python this_script.py  (cwd: ~/email-api)
  from sqlmodel import Session, select
  from app.db import engine, init_db
  from app.models import Mailbox, Tenant, UserMailbox
  init_db()
  with Session(engine) as s:
      t = s.exec(select(Tenant)).first() or Tenant(name="Demo Tenant")
      s.add(t); s.flush()
      mb = Mailbox(tenant_id=t.id, email="support@agency.gov",
                   display_name="ACE Support", integrated=True)
      s.add(mb); s.commit(); s.refresh(mb)
      s.add(UserMailbox(user_email="demo@agency.gov", mailbox_id=mb.id)); s.commit()
  ```

  Then log in as `demo@agency.gov` (role User) and the onboarding gate is skipped.
