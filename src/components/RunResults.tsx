import type { RunResult } from "../types";

export function RunResults({ result, running }: { result: RunResult; running?: boolean }) {
  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <h3 style={{ margin: 0 }}>{running ? "Dry-run in progress…" : "Dry-run result"}</h3>
          <span className={`pill ${running ? "pill-running" : "pill-ok"}`}>
            {running ? "running" : "no mail modified"}
          </span>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          {running && result.message_count === 0 && result.node_log.length === 0
            ? "Starting flow…"
            : `${result.message_count} message(s) processed.`}
        </p>
      </div>

      {result.schedule && (
        <div className="card">
          <h3>Schedule</h3>
          <p className="muted" style={{ marginTop: 0, marginBottom: 0 }}>
            {result.schedule.simulated
              ? `Would run this flow ${result.schedule.description} - no job was registered.`
              : `Runs ${result.schedule.description}.`}
          </p>
        </div>
      )}

      {result.digest && (
        <div className="card">
          <h3>Daily digest</h3>
          <div className="digest">{result.digest}</div>
        </div>
      )}

      {result.rag_index && (
        <div className="card">
          <h3>RAG index</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            {result.rag_index.simulated
              ? "Simulated - no vectors were written."
              : "Indexed and ready for chat."}
          </p>
          <table className="data">
            <tbody>
              <tr>
                <th style={{ textAlign: "left", width: "40%" }}>Collection</th>
                <td>{result.rag_index.collection}</td>
              </tr>
              <tr>
                <th style={{ textAlign: "left" }}>Folder</th>
                <td>{result.rag_index.folder}</td>
              </tr>
              <tr>
                <th style={{ textAlign: "left" }}>Messages</th>
                <td>{result.rag_index.message_count}</td>
              </tr>
              <tr>
                <th style={{ textAlign: "left" }}>Chunks</th>
                <td>
                  {result.rag_index.chunk_count}{" "}
                  <span className="muted">({result.rag_index.chunk_size} chars each)</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {result.chat_responses.length > 0 && (
        <div className="card">
          <h3>Chat bot</h3>
          {result.chat_responses.map((c, i) => (
            <div key={i} style={{ marginBottom: i < result.chat_responses.length - 1 ? 16 : 0 }}>
              <p className="muted" style={{ marginTop: 0, marginBottom: 4 }}>
                <span className="tag">{c.model}</span> {c.prompt}
              </p>
              {c.usage && (
                <p className="muted" style={{ marginTop: 0, marginBottom: 4, fontVariantNumeric: "tabular-nums" }}>
                  {c.usage.total_tokens.toLocaleString()} tokens
                  {" · "}
                  {c.usage.prompt_tokens.toLocaleString()} in
                  {" / "}
                  {c.usage.completion_tokens.toLocaleString()} out
                  {c.usage.cost != null ? ` · cost ${c.usage.cost}` : ""}
                </p>
              )}
              <div className="digest">{c.response}</div>
            </div>
          ))}
        </div>
      )}

      {result.messages.length > 0 && (
        <div className="card">
          <h3>Messages</h3>
          <table className="data">
            <thead>
              <tr>
                <th>Subject</th>
                <th>From</th>
                <th>Category</th>
                <th>Conf.</th>
              </tr>
            </thead>
            <tbody>
              {result.messages.map((m) => (
                <tr key={m.id}>
                  <td>{m.subject || "(no subject)"}</td>
                  <td className="muted">{m.from}</td>
                  <td>{m.category ? <span className="tag">{m.category}</span> : <span className="muted">-</span>}</td>
                  <td className="muted">
                    {typeof m.confidence === "number" ? m.confidence.toFixed(2) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.actions.length > 0 && (
        <div className="card">
          <h3>Simulated actions</h3>
          <ul className="actions-list">
            {result.actions.map((a, i) => (
              <li key={i}>
                <span className="action-type">{a.type}</span>
                <span>{a.detail}</span>
                {a.subject && <span className="muted"> - {a.subject}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h3>Node log</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Node</th>
              <th>Type</th>
              <th>Status</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {result.node_log.map((n, i) => (
              <tr key={i}>
                <td>{n.node}</td>
                <td className="muted">{n.type}</td>
                <td><span className={`pill pill-${n.status}`}>{n.status}</span></td>
                <td className="muted">{n.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
