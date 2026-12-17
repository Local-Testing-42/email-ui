import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Flow, MailboxSummary, Template } from "../types";

export function AdminView() {
  const [mailboxes, setMailboxes] = useState<MailboxSummary[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listMailboxes(), api.listFlows(), api.listTemplates()])
      .then(([m, f, t]) => {
        setMailboxes(m);
        setFlows(f);
        setTemplates(t);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load admin data"));
  }, []);

  return (
    <div className="stack">
      {error && <div className="banner banner-err">{error}</div>}

      <div className="card">
        <h3>Integrated mailboxes</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Email</th>
              <th>Tenant</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {mailboxes.map((m) => (
              <tr key={m.id}>
                <td>{m.email}</td>
                <td className="muted">#{m.tenant_id}</td>
                <td>
                  <span className={m.integrated ? "pill pill-ok" : "pill pill-skipped"}>
                    {m.integrated ? "integrated" : "pending"}
                  </span>
                </td>
              </tr>
            ))}
            {mailboxes.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">No mailboxes yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Flows across all tenants</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Name</th>
              <th>Mailbox</th>
              <th>Active</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {flows.map((f) => (
              <tr key={f.id}>
                <td>{f.name}</td>
                <td className="muted">{f.mailbox_email}</td>
                <td>
                  <span className={f.active ? "pill pill-ok" : "pill pill-skipped"}>
                    {f.active ? "active" : "draft"}
                  </span>
                </td>
                <td className="muted">{new Date(f.updated_at).toLocaleString()}</td>
              </tr>
            ))}
            {flows.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">No flows yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>CCAIS template gallery</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Official CCAIS starter flows available for users to fork.
        </p>
        {templates.map((t) => (
          <div className="template-item" key={t.id}>
            <h4>{t.name} <span className="tag">{t.key}</span></h4>
            <p>{t.description}</p>
          </div>
        ))}
        {templates.length === 0 && (
          <p className="muted" style={{ margin: 0 }}>No templates seeded.</p>
        )}
      </div>
    </div>
  );
}
