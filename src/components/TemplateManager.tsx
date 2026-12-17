import { useEffect, useState } from "react";
import { formatRunTime } from "../utils/time";
import { RichTextEditor } from "./RichTextEditor";
import { Button } from "./ui";

export type TemplateFieldDef = {
  key: string;
  label: string;
  kind: "input" | "textarea" | "richtext";
  placeholder?: string;
  rows?: number;
};

type ManagedTemplate = {
  id: number;
  name: string;
  updated_at: string;
};

type Props<T extends ManagedTemplate> = {
  kindLabel: string;
  emptyHint: string;
  fields: TemplateFieldDef[];
  previewKey: string;
  previewHtml?: boolean;
  list: () => Promise<T[]>;
  create: (values: Record<string, string>) => Promise<T>;
  update: (id: number, values: Record<string, string>) => Promise<T>;
  remove: (id: number) => Promise<void>;
};

type Draft = { id: number | null; values: Record<string, string> };

export function TemplateManager<T extends ManagedTemplate>({
  kindLabel,
  emptyHint,
  fields,
  previewKey,
  previewHtml = false,
  list,
  create,
  update,
  remove,
}: Props<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    list()
      .then((rows) => alive && setItems(rows))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Failed to load templates"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [list]);

  const emptyValues = (): Record<string, string> =>
    Object.fromEntries([["name", ""], ...fields.map((f) => [f.key, ""])]);

  const startNew = () => {
    setDraft({ id: null, values: emptyValues() });
    setError(null);
  };

  const startEdit = (item: T) => {
    const raw = item as unknown as Record<string, unknown>;
    const values: Record<string, string> = { name: item.name };
    for (const f of fields) values[f.key] = String(raw[f.key] ?? "");
    setDraft({ id: item.id, values });
    setError(null);
  };

  const setValue = (key: string, value: string) =>
    setDraft((d) => (d ? { ...d, values: { ...d.values, [key]: value } } : d));

  const saveDraft = async () => {
    if (!draft) return;
    if (!draft.values.name.trim()) {
      setError("Template name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    const values = { ...draft.values, name: draft.values.name.trim() };
    try {
      if (draft.id == null) {
        const created = await create(values);
        setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        const updated = await update(draft.id, values);
        setItems((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      }
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item: T) => {
    setError(null);
    try {
      await remove(item.id);
      setItems((prev) => prev.filter((t) => t.id !== item.id));
      if (draft?.id === item.id) setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete template");
    }
  };

  return (
    <div>
      {error && <div className="banner banner-err">{error}</div>}

      <div className="spread" style={{ marginBottom: 12 }}>
        <p className="muted" style={{ margin: 0 }}>{emptyHint}</p>
        <Button variant="primary" size="sm" onClick={startNew}>
          New {kindLabel}
        </Button>
      </div>

      {draft && (
        <div className="card center-panel-card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>
            {draft.id == null ? `New ${kindLabel}` : `Edit ${kindLabel}`}
          </h3>
          <label className="field">
            <span>Name</span>
            <input
              value={draft.values.name}
              onChange={(e) => setValue("name", e.target.value)}
            />
          </label>
          {fields.map((f) =>
            f.kind === "richtext" ? (
              <div className="field" key={f.key}>
                <span style={{ display: "block", color: "var(--muted)", marginBottom: 5 }}>
                  {f.label}
                </span>
                <RichTextEditor
                  value={draft.values[f.key]}
                  onChange={(html) => setValue(f.key, html)}
                />
              </div>
            ) : (
              <label className="field" key={f.key}>
                <span>{f.label}</span>
                {f.kind === "textarea" ? (
                  <textarea
                    rows={f.rows ?? 6}
                    value={draft.values[f.key]}
                    placeholder={f.placeholder}
                    onChange={(e) => setValue(f.key, e.target.value)}
                  />
                ) : (
                  <input
                    value={draft.values[f.key]}
                    placeholder={f.placeholder}
                    onChange={(e) => setValue(f.key, e.target.value)}
                  />
                )}
              </label>
            )
          )}
          <div className="row gap" style={{ margin: 0 }}>
            <Button variant="primary" size="sm" onClick={saveDraft} loading={saving}>
              Save
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card center-panel-card">
          <p className="muted" style={{ margin: 0 }}>Loading…</p>
        </div>
      ) : items.length === 0 && !draft ? (
        <div className="card center-panel-card">
          <p className="muted" style={{ margin: 0 }}>
            No {kindLabel}s yet. Create one with the button above.
          </p>
        </div>
      ) : (
        <div className="center-panel-grid">
          {items.map((t) => (
            <div className="card template-item" key={t.id}>
              <h4>{t.name}</h4>
              {previewHtml ? (
                <div
                  className="reply-template-preview rte-preview"
                  dangerouslySetInnerHTML={{
                    __html:
                      String((t as unknown as Record<string, unknown>)[previewKey] ?? "") ||
                      "<span class='muted'>(empty)</span>",
                  }}
                />
              ) : (
                <p className="reply-template-preview">
                  {String((t as unknown as Record<string, unknown>)[previewKey] ?? "") || "(empty)"}
                </p>
              )}
              <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>
                Updated {formatRunTime(t.updated_at)}
              </p>
              <div className="row gap" style={{ margin: 0 }}>
                <Button size="sm" onClick={() => startEdit(t)}>
                  Edit
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => deleteItem(t)}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
