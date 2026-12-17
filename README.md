# ccais-email-platform-web

Frontend for the **self-service email automation platform** (Demo MVP).

React + TypeScript (Vite) with a **React Flow** drag-and-drop flow builder.
Talks to `ccais-email-platform-api`.

> Demo scope: mock PIV/SSO login (choose email + role), link mailboxes under
> Inboxes, drag together a flow, and run a **dry-run** (real LLM classify /
> summarize, simulated file / reply). No mail is ever modified.

## Layout

```
src/
  main.tsx            app bootstrap + React Flow styles
  App.tsx             shell: topbar, User/Admin tab switch
  api/client.ts       typed fetch client (Bearer token)
  auth/session.tsx    session context (login/whoami/logout)
  views/
    LoginView.tsx     mock PIV login, role toggle
    UserView.tsx      preload + templates + builder + dry-run results
    AdminView.tsx     mailboxes, all flows, template gallery
  builder/
    FlowCanvas.tsx    React Flow canvas (drag-drop, connect, select)
    Palette.tsx       draggable node palette
    NodeConfigPanel.tsx  side-panel config for the selected node
    nodes.tsx         custom node renderer
    palette.ts        node kinds + config field definitions
  components/
    FolderTree.tsx    mailbox folder tree
    RunResults.tsx    digest + categorized messages + simulated actions + node log
```

## Run locally

Requires Node 18+ and the API running (default http://localhost:8000).

```bash
npm install
cp .env.example .env      # set VITE_API_BASE_URL if the API is not on :8000
npm run dev               # http://localhost:5173
```

## Demo walkthrough

1. Start `ccais-email-platform-api`, then `npm run dev` here.
2. Sign in with your email - choose User or Admin (and optional team groups).
3. Open **Inboxes** and link a mailbox, then preload folder counts (read-only Graph).
4. Pick the **ACE support sorting + digest** template (or start blank and drag nodes).
5. Tweak node config in the right panel, then **Run dry-run**.
6. Review the daily digest, per-message categories, and simulated file/reply actions.
7. Switch to **Admin** to see mailboxes, flows, and the seeded template gallery.
