import { useState } from "react";
import { api } from "../api/client";
import { AddInboxWizard } from "./AddInboxWizard";
import { FolderTree } from "./FolderTree";
import { Button } from "./ui";
import type { MailboxSummary, Preload } from "../types";

type Props = {
  mailboxes: MailboxSummary[];
  activeMailboxId: number | null;
  preload: Preload | null;
  preloading: boolean;
  adding: boolean;
  onSelectMailbox: (mailboxId: number) => void;
  onAddMailbox: (email: string, code?: string) => Promise<void>;
  onRemoveMailbox: (mailboxId: number) => void;
  onRefresh: () => void;
};

export function MailboxView({
  mailboxes,
  activeMailboxId,
  preload,
  preloading,
  adding,
  onSelectMailbox,
  onAddMailbox,
  onRemoveMailbox,
  onRefresh,
}: Props) {
  const [wizardOpen, setWizardOpen] = useState(false);
  const active = mailboxes.find((m) => m.id === activeMailboxId) ?? null;

  return (
    <div className="dashboard-home">
      <header className="dashboard-hero">
        <div>
          <h1 className="dashboard-title">Inboxes</h1>
          <p className="dashboard-subtitle muted">
            Link one or more integrated mailboxes to build and dry-run flows against them.
          </p>
        </div>
        <div className="row gap" style={{ margin: 0 }}>
          {active && active.integrated && (
            <Button size="md" onClick={onRefresh} loading={preloading}>
              Refresh folders
            </Button>
          )}
          <Button variant="primary" onClick={() => setWizardOpen(true)}>
            Add inbox
          </Button>
        </div>
      </header>

      {wizardOpen && (
        <AddInboxWizard
          variant="modal"
          adding={adding}
          onAddMailbox={onAddMailbox}
          onClose={() => setWizardOpen(false)}
        />
      )}

      {mailboxes.length === 0 ? (
        <div className="card center-panel-card">
          <p className="muted" style={{ margin: 0 }}>
            No inboxes linked yet. Use Add inbox to connect your first mailbox.
          </p>
        </div>
      ) : (
        <div className="inbox-layout">
          <div className="card inbox-list-card">
            <h3 style={{ marginTop: 0 }}>Your inboxes</h3>
            <ul className="inbox-list">
              {mailboxes.map((mb) => (
                <li key={mb.id} className={mb.id === activeMailboxId ? "inbox-item active" : "inbox-item"}>
                  <button
                    type="button"
                    className="inbox-select"
                    onClick={() => onSelectMailbox(mb.id)}
                  >
                    <span className="inbox-select-name">{mb.display_name || mb.email}</span>
                    <span className="muted inbox-email">{mb.email}</span>
                  </button>
                  <div className="inbox-item-footer">
                    {mb.integrated ? (
                      <span className="pill pill-ok">Integrated</span>
                    ) : (
                      <span className="pill pill-skipped">Pending</span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveMailbox(mb.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card inbox-detail-card">
            {!active && <p className="muted">Select an inbox to view folders.</p>}

            {active && !active.integrated && (
              <p className="muted">
                {active.email} is linked but not yet integrated. Contact your admin to complete
                setup.
              </p>
            )}

            {active?.integrated && preloading && !preload && (
              <p className="muted">Loading mailbox folders from Microsoft Graph…</p>
            )}

            {active?.integrated && preload && preload.mailbox_id === active.id && (
              <>
                <div className="spread" style={{ marginBottom: 12 }}>
                  <div>
                    <div className="dashboard-item-name">{preload.display_name}</div>
                    <div className="muted inbox-email">{preload.email}</div>
                  </div>
                  <span className="pill pill-ok">Active</span>
                </div>
                <p className="muted mailbox-summary">
                  Inbox: {preload.inbox.totalItemCount} items
                  {preload.inbox.unreadItemCount > 0
                    ? `, ${preload.inbox.unreadItemCount} unread`
                    : ""}
                </p>
                <FolderTree
                  folders={preload.folders}
                  loadChildren={(folderId) => api.folderChildren(active.id, folderId)}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
