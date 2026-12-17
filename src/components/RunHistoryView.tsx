import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { RunDetail, RunResult, RunSummary } from "../types";
import { formatRunTime } from "../utils/time";
import { RunResults } from "./RunResults";
import { Button } from "./ui";

type Props = {
  runs: RunSummary[];
  loading: boolean;
  onRefresh: () => void;
};

function statusPillClass(status: string): string {
  if (status === "ok") return "pill pill-ok";
  if (status === "error") return "pill pill-error";
  return "pill";
}

function toRunResult(detail: RunDetail): RunResult {
  return { ...api.emptyRunResult(), ...detail.result };
}

export function RunHistorySection({ runs, loading, onRefresh }: Props) {
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedRunId == null) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    setDetail(null);
    setDetailError(null);
    api
      .getRun(selectedRunId)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch((e) => {
        if (!cancelled) setDetailError(e instanceof Error ? e.message : "Failed to load run");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRunId]);

  if (selectedRunId != null) {
    return (
      <div className="stack">
        <div className="spread">
          <div>
            <h3 style={{ margin: 0 }}>
              {detail ? `Run #${detail.id} - ${detail.flow_name}` : `Run #${selectedRunId}`}
            </h3>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              {detail
                ? `${detail.mailbox_email} · ${formatRunTime(detail.created_at)}`
                : "Loading run…"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedRunId(null)}
          >
            ← All runs
          </Button>
        </div>

        {detailError && <div className="banner banner-err">{detailError}</div>}
        {detail?.result?.error && (
          <div className="banner banner-err">{detail.result.error}</div>
        )}
        {detail && <RunResults result={toRunResult(detail)} />}
      </div>
    );
  }

  return (
    <div className="card center-panel-card">
      <div className="spread">
        <p className="muted" style={{ margin: 0 }}>
          Logs from previous flow runs.
        </p>
        <Button size="sm" onClick={onRefresh} loading={loading}>
          Refresh
        </Button>
      </div>

      {runs.length === 0 ? (
        <p className="muted" style={{ marginBottom: 0 }}>
          No runs recorded yet. Save a flow, then run it - each run of a saved flow is logged
          here.
        </p>
      ) : (
        <table className="data" style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th>Flow</th>
              <th>Status</th>
              <th>Messages</th>
              <th>When</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="dashboard-item-name">{r.flow_name}</span>
                  <p className="dashboard-item-desc muted">{r.mailbox_email}</p>
                </td>
                <td>
                  <span className={statusPillClass(r.status)}>{r.status}</span>
                </td>
                <td className="muted">{r.message_count}</td>
                <td className="muted">{formatRunTime(r.created_at)}</td>
                <td style={{ textAlign: "right" }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedRunId(r.id)}
                  >
                    View log
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
