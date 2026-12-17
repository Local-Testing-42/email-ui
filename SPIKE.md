# Self-Service Email Automation Platform - Spike Findings

**Status:** Demo MVP complete (spike validated)  
**Repos:** [`ccais-email-platform-api`](../ccais-email-platform-api) · [`ccais-email-platform-web`](.)  
**Date:** July 2026

---

## Executive Summary

The existing AI email manager (daily digest summarization for ACE, NTC, and similar clients) can be transformed into a **scalable, self-service platform**. This spike proves the core technical bet: **config-driven flows replace hardcoded Python branches**, teams configure automation visually, and the proven classify + summarize pipeline runs unchanged behind a flow interpreter.

The demo pair in this workspace implements that model end-to-end:

| Layer | Repo | What it proves |
|-------|------|----------------|
| Backend | `ccais-email-platform-api` | Config-driven flow engine, real Graph read + real LLM classify/summarize, simulated write actions |
| Frontend | `ccais-email-platform-web` | Self-service flow builder, mailbox preload, dry-run results with digest display |

**Recommendation:** Proceed to an MVP that adds production auth, PostgreSQL, async scheduling, and gated Graph write actions. The spike de-risks the hardest product questions (visual configuration, LLM pipeline reuse, folder-aware triggers). Remaining work is largely operational hardening and multi-mailbox onboarding.

---

## Background: Current AI Email Manager

The production pattern in use today (e.g. ACE, NTC):

1. **Outlook routing rules** sort messages into designated folders.
2. An **AI process** aggregates and summarizes content from those folders.
3. A **consolidated daily digest** is created with clearly labeled sections per mailbox/folder.
4. Long threads are condensed into concise, topic-level summaries optimized for mobile reading.

This works well for individual clients but requires engineering involvement to change categories, rules, folder paths, or digest style. Each client is effectively a bespoke deployment.

---

## Spike Objective

Determine the technical feasibility, architectural approach, and required components to convert the existing AI email manager into a **multi-tenant self-service platform** where any team can independently configure mailbox automation, summarization, and routing.

**Outcome:** Feasible. The demo repos in this workspace are the spike artifact.

---

## Recommended Architecture

### Target production architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Web App (React + React Flow)                                           │
│  Login · Mailbox onboarding · Flow builder · Run history · Admin        │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS / Bearer (Entra OIDC)
┌───────────────────────────────▼─────────────────────────────────────────┐
│  Platform API (FastAPI)                                                 │
│  Session · Tenants/Mailboxes · Flows CRUD · Templates · Run triggers    │
└───────────┬─────────────────────────────┬───────────────────────────────┘
            │                             │
┌───────────▼──────────┐      ┌───────────▼──────────┐
│  Job Queue (Redis)   │      │  PostgreSQL            │
│  + Worker pool       │      │  Tenants, Mailboxes,   │
│  + Scheduler (leader │      │  Flows (JSONB), Runs,  │
│    lock)             │      │  Users, Audit log      │
└───────────┬──────────┘      └────────────────────────┘
            │
┌───────────▼─────────────────────────────────────────────────────────────┐
│  Flow Engine (interpreter + node plugins)                               │
│  trigger → classify → summarize → file → reply                          │
└───────┬─────────────────────────────┬───────────────────────────────────┘
        │                             │
┌───────▼────────────┐      ┌─────────▼──────────┐
│  Microsoft Graph   │      │  Open WebUI (LLM)  │
│  Mail read/write   │      │  Classify/summarize│
└────────────────────┘      └────────────────────┘
```

### Design principles validated by the spike

| Principle | Demo implementation | Production extension |
|-----------|--------------------|-----------------------|
| **Config, not code** | Flow documents stored as JSON (`nodes` + `edges`); ACE taxonomy is data in templates, not Python branches | Per-tenant custom categories/rules in node config |
| **Read-first, write-gated** | Graph is read-only; file/reply nodes are simulated | Real Graph moves/send behind per-tenant write permission |
| **Tenant isolation** | `Tenant → Mailbox → Flow` hierarchy in DB; RBAC by role | Per-tenant secrets, mailbox consent, row-level scoping |
| **Template gallery** | Seeded ACE + daily-digest starters | Admin-curated + team-shared templates |
| **Dry-run before live** | Synchronous dry-run returns digest + simulated actions | Same path, then promote to scheduled live runs |

### Data model (already in demo)

```
Tenant
  └── Mailbox (email, integrated, display_name)
        └── Flow (name, active, document[JSON])
              └── Run (status, dry_run, result[JSON])

Template (gallery - not tenant-scoped)
```

Flow documents use the **React Flow shape** (`nodes`, `edges`) so the web builder and API engine share one schema.

### Flow node types

| Node | Demo behavior | Production behavior |
|------|---------------|---------------------|
| `trigger` | Pull messages from a configured folder (cap: `DRYRUN_MAX_MESSAGES`) | Same; scheduler fires on cron or interval |
| `classify` | Real LLM via Open WebUI; ACE or custom taxonomy | Same; batch size 6, JSON parse |
| `summarize` | Real LLM daily digest (mobile-friendly Markdown) | Same; style configurable |
| `file` | **Simulated** - records intended `{parent}/{category}` move | Graph `move` to resolved folder path |
| `reply` | **Simulated** - records intended auto-reply | Graph send (template-driven) |

The interpreter topologically orders nodes (triggers first), executes each, and aggregates results into a single run payload (digest, messages, actions, node log).

---

## Reusable Components from Current Solution

These are **ported from `ccais-email-service`** and live in `ccais-email-platform-api/core/`:

| Component | Location | Reuse notes |
|-----------|----------|-------------|
| Graph HTTP client | `core/graph/client.py` | Thin wrapper; production-ready with app-only auth swap |
| ROPC token acquisition | `core/graph/auth.py` | Replace with app-only + Application Access Policy |
| Mailbox read helpers | `core/graph/mailbox.py` | Inbox counts, folder tree, path resolution, message fetch |
| OWUI chat client | `core/owui/client.py` | SSE streaming + JSON responses |
| LLM batching + JSON parse | `core/llm/batching.py`, `core/llm/parse.py` | Prompt assembly, structured output extraction |
| ACE taxonomy as data | `core/templates/seed_templates.py` | 15 categories + rules text + starter flows |
| Flow interpreter | `app/engine/interpreter.py` | Topo sort, node dispatch, result aggregation |
| Classify / summarize nodes | `app/engine/nodes/` | Real LLM integration, unchanged for MVP |
| API route structure | `app/routes/` | CRUD patterns, RBAC hooks ready for real auth |

**Frontend reusable pieces** (`ccais-email-platform-web/src/`):

| Component | Location | Reuse notes |
|-----------|----------|-------------|
| Session context | `auth/session.tsx` | Swap mock login for Entra OIDC redirect |
| Typed API client | `api/client.ts` | Bearer token pattern carries forward |
| Flow builder | `builder/*` | React Flow canvas, palette, schema-driven config panel |
| Folder tree | `components/FolderTree.tsx` | Mailbox context for trigger node config |
| Run results | `components/RunResults.tsx` | Digest, categories, simulated actions, node log |
| User / Admin views | `views/UserView.tsx`, `views/AdminView.tsx` | Core UX shell for MVP expansion |

### What must be built for production (not in demo)

| Gap | Current state | MVP need |
|-----|---------------|----------|
| Database | SQLite file | PostgreSQL + JSONB + migrations |
| Auth | Mock base64 tokens (`email` + `role`) | Entra OIDC / PIV; real user + tenant membership |
| Graph auth | ROPC service account, global `.env` | App-only Graph + Application Access Policy per mailbox |
| Multi-mailbox | Link mailboxes in-app under Inboxes (Graph service account) | Per-tenant mailbox onboarding + consent flow |
| Write actions | Simulated file/reply | Real Graph move/send, gated by tenant permission |
| Scheduling | `Flow.active` flag exists but unused | Redis queue + worker pool + leader-locked scheduler |
| Execution | Inline synchronous HTTP dry-run | Async jobs, retries, idempotency, run history UI |
| User model | Ephemeral token principal | Persistent users linked to tenants |
| Secrets | `.env` file | Azure Key Vault or equivalent |
| Observability | Basic logging | Metrics, tracing, audit log for mail actions |

---

## Feasibility: Mailbox Authorization and Dynamic Configuration

### Mailbox authorization - **feasible with known constraints**

| Approach | Feasibility | Notes |
|----------|-------------|-------|
| **Service account + Full Access** (current demo) | Proven | `GRAPH_USERNAME` acquires token via ROPC; reads target mailbox via `/users/{upn}` when different from `/me`. Requires `Mail.Read.Shared` (delegated, admin-consented). Works for pilot tenants with IT cooperation. |
| **Application permissions + Application Access Policy** | Recommended for MVP | App-only Graph token scoped to specific mailboxes via Exchange Application Access Policy. Avoids ROPC; aligns with Microsoft guidance. Requires Entra admin to configure policy per mailbox. |
| **Delegated OAuth per user** | Feasible for self-service | User consents to `Mail.ReadWrite`; platform stores refresh token per mailbox. Best UX for self-service onboarding; requires consent UI and token lifecycle management. |
| **Hybrid** | Likely production path | Admin-provisioned service mailboxes use app-only; end-user mailboxes use delegated consent. |

Mailboxes are linked in-app under Inboxes; Graph access uses the shared service account (`GRAPH_USERNAME` / `GRAPH_PASSWORD`) with Full Access to those mailboxes.

### Dynamic configuration - **feasible, core spike win**

The spike's central finding is that **all client-specific logic can live in flow documents**:

- **Folder paths** - trigger node `folder` field (e.g. `GEMINI SORTING/ACE PASSWORD RESET REQUEST`); resolved at runtime via `resolve_inbox_folder_path`.
- **Categories and rules** - classify node `categorySet` (`ace` | `custom`), `categories[]`, and `rules` text; no code deploy to change taxonomy.
- **Digest style** - summarize node `style` (`mobile` | `detailed`); prompt adapts accordingly.
- **Filing parent** - file node `parent` folder; maps `category → {parent}/{category}`.
- **Reply template** - reply node `template` text.

Teams edit these in the React Flow builder config panel (`builder/palette.ts` defines the schema). Saving a flow persists the document to the API. **No engineering ticket required for taxonomy or folder changes.**

---

## High-Level UI Flow: Onboarding and Setup

### Current demo flow (implemented)

```
Sign in (mock PIV)
    │
    ▼
Mailbox linked under Inboxes? ──no──► Link a mailbox (service account Full Access)
    │ yes
    ▼
Preload mailbox (folder tree + inbox counts)
    │
    ▼
Choose starting point
    ├── Template gallery (ACE sorting + digest, daily digest only)
    ├── Saved flow
    └── Blank canvas
    │
    ▼
Build flow (drag nodes, connect edges, configure in side panel)
    │
    ▼
Save flow ──► Run dry-run
    │
    ▼
Review results (digest, categories, simulated actions, node log)
    │
    ▼
Admin tab (optional): view all mailboxes, flows, templates
```

### Recommended MVP onboarding flow (to build)

```
1. Sign in (Entra OIDC / PIV)
       │
2. Tenant selection or auto-provision
       │
3. Connect mailbox
       ├── Admin: register mailbox + grant Application Access Policy
       └── User: OAuth consent (Mail.ReadWrite)
       │
4. Preload confirmation (folder tree visible)
       │
5. Choose template or start blank
       │
6. Configure + save flow
       │
7. Dry-run → review digest
       │
8. Activate flow (schedule: daily at HH:MM)
       │
9. Run history + digest archive
```

**Demo gaps for MVP UI:** no mailbox connect wizard, no flow activation toggle in UI, no run history view, no scheduled-run status. The `UserView` three-column builder layout (`palette | canvas | config`) is the right production shell.

---

## Risks, Assumptions, and Dependencies

### Assumptions

- Microsoft 365 / Exchange Online is the mail system (Graph API).
- Open WebUI (or equivalent LLM gateway) remains the classify/summarize backend.
- Teams continue to use Outlook folder rules for upstream sorting; the platform reads from configured folders rather than replacing Exchange transport rules.
- IT admins can grant mailbox access (Application Access Policy or Full Access) for pilot tenants.
- Daily digest cadence (not real-time) is acceptable for MVP.

### Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Graph throttling on multi-tenant scale | Runs fail or slow | Batch reads, backoff, per-mailbox rate limits, worker pool sizing |
| ROPC deprecation / security policy | Demo auth breaks | Move to app-only + OAuth before MVP |
| LLM cost at scale | Budget overrun | Message caps, batching (already at 6), caching, tiered models |
| Incorrect LLM classification | Wrong folder / digest quality | Dry-run first, confidence scores in UI, human review queue (post-MVP) |
| Application Access Policy admin burden | Slow tenant onboarding | Document runbook; explore delegated OAuth for self-service |
| Simulated → real write actions | Data loss / misfiled mail | Write gate per tenant, dry-run default, audit log, rollback plan |
| Single-region SQLite demo | Not representative | PostgreSQL + migrations in MVP sprint 1 |

### Dependencies

| Dependency | Purpose | Demo config |
|------------|---------|-------------|
| Azure Entra ID | App registration, tokens | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` |
| Microsoft Graph API | Mail read (write in MVP) | `GRAPH_USERNAME`, `GRAPH_PASSWORD` |
| Open WebUI | LLM classify + summarize | `OWUI_BASE_URL`, `OWUI_API_KEY`, `OWUI_MODEL` |
| PostgreSQL (MVP) | Persistent multi-tenant data | Replace `DATABASE_URL=sqlite:///./demo.db` |
| Redis (MVP) | Job queue + scheduler | Not in demo |
| `ccais-email-service` | Source of ported Graph/LLM logic | Reference only; not a runtime dependency |

---

## MVP Recommendation

### MVP scope

**Goal:** One production-ready tenant can connect a mailbox, configure a flow from templates, dry-run it, activate a daily schedule, and receive a real digest - with optional gated file actions.

**In scope**

- PostgreSQL + Alembic migrations
- Entra OIDC login (replace mock tokens)
- App-only Graph + Application Access Policy for one pilot mailbox
- Async run execution (Redis queue + worker)
- Daily scheduler for active flows
- Dry-run + live run modes
- Flow builder UI (existing demo, plus activate toggle + run history)
- Real classify + summarize (already working)
- Simulated file/reply in MVP v1; real write actions in MVP v1.1

**Out of scope for MVP**

- Multi-region deployment
- Delegated OAuth self-service mailbox connect (can follow in v1.1)
- Custom template sharing across tenants
- Human-in-the-loop review queue
- NTC-specific variants beyond ACE template data

### Engineering feasibility and constraints

| Area | Feasibility | Constraint |
|------|-------------|------------|
| Config-driven flows | **Proven** | Node types are plugins; new nodes need backend + palette entry |
| LLM pipeline | **Proven** | Depends on OWUI availability and model quality |
| Graph read | **Proven** | Folder depth capped at 2 in demo tree; increase for production |
| Graph write | **Feasible, not demo'd** | Requires `Mail.ReadWrite` or equivalent; must gate carefully |
| Multi-tenant data model | **Schema ready** | Runtime is single-mailbox demo |
| Self-service UI | **Shell ready** | Mailbox connect and scheduling UI needed |
| Scheduling | **Not demo'd** | Standard queue + cron pattern; no blockers |

---

## Rough Level-of-Effort Estimate (MVP)

Estimates assume one backend + one frontend engineer, familiar with the codebase. Ranges account for environment/access setup variance.

| Workstream | Estimate | Notes |
|------------|----------|-------|
| PostgreSQL + migrations + seed | 1–2 weeks | Port SQLModel models; JSONB flow docs |
| Entra OIDC auth + user/tenant model | 2–3 weeks | Replace mock login; web + API |
| App-only Graph + access policy runbook | 1–2 weeks | Drop ROPC; document IT steps |
| Redis queue + worker + scheduler | 2–3 weeks | Async runs; leader lock for cron |
| Real file/reply Graph actions (gated) | 2–3 weeks | After read path stable |
| MVP UI: mailbox connect, activate, history | 2–3 weeks | Extend existing views |
| Observability + audit log | 1–2 weeks | Run status, mail action audit |
| QA, pilot tenant, hardening | 2–3 weeks | End-to-end with one client |
| **Total MVP** | **~13–21 weeks** | ~3–5 months; parallel work can compress |

A **minimal pilot** (PostgreSQL + OIDC + scheduler + dry-run only, no real writes) could ship in **~8–10 weeks**.

---

## Acceptance Criteria Mapping

| Criterion | Status | Where documented |
|-----------|--------|------------------|
| Document answering key questions | **Met** | This document |
| Recommended architecture for self-service, multi-tenant email manager | **Met** | [Recommended Architecture](#recommended-architecture) |
| Reusable components identified | **Met** | [Reusable Components](#reusable-components-from-current-solution) |
| Feasibility of mailbox authorization and dynamic configuration | **Met** | [Feasibility](#feasibility-mailbox-authorization-and-dynamic-configuration) |
| High-level UI flow for onboarding and setup | **Met** | [UI Flow](#high-level-ui-flow-onboarding-and-setup) |
| Risks, assumptions, dependency list | **Met** | [Risks, Assumptions, and Dependencies](#risks-assumptions-and-dependencies) |
| Rough LOE for MVP | **Met** | [LOE Estimate](#rough-level-of-effort-estimate-mvp) |
| MVP recommendation clearly defined | **Met** | [MVP Recommendation](#mvp-recommendation) |
| Engineering feasibility and constraints documented | **Met** | [Engineering feasibility table](#engineering-feasibility-and-constraints) |

---

## Running the Demo

### Backend

```bash
cd ccais-email-platform-api
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill AZURE_*/GRAPH_*/OWUI_*
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd ccais-email-platform-web
npm install
cp .env.example .env   # VITE_API_BASE_URL=http://localhost:8000
npm run dev             # http://localhost:5173
```

### Demo walkthrough

1. Sign in (mock PIV), then link a mailbox under **Inboxes**.
2. **Preload mailbox** - inbox counts + folder tree (read-only Graph).
3. Pick the **ACE support sorting + digest** template (or build from blank).
4. Tweak node config (folder, categories, rules, digest style).
5. **Run dry-run** - real LLM classify/summarize; simulated file/reply.
6. Review the daily digest, per-message categories, and simulated actions.
7. Switch to **Admin** to see mailboxes, flows, and the template gallery.

See also: [API README](../ccais-email-platform-api/README.md) · [Web README](./README.md)

---

## Conclusion

The spike demonstrates that the proven ACE/NTC daily digest model **generalizes cleanly** into a config-driven platform. The hardest product questions - visual flow configuration, LLM pipeline reuse, folder-aware triggers, and dry-run preview - are solved in the demo repos. The path to MVP is primarily **production hardening** (auth, database, scheduling, write gates) rather than re-architecting the core engine.

The team can begin MVP planning with confidence that the technical approach is sound and the reusable surface area from `ccais-email-service` is substantial.
