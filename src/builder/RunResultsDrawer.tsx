import { RunResults } from "../components/RunResults";
import type { RunResult } from "../types";

type Props = {
  open: boolean;
  onToggle: () => void;
  result: RunResult;
  running?: boolean;
};

function ResultsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13" strokeLinecap="round" />
      <path d="M3 6h.01M3 12h.01M3 18h.01" strokeLinecap="round" />
    </svg>
  );
}

export function RunResultsDrawer({ open, onToggle, result, running }: Props) {
  return (
    <div className={open ? "results-drawer-shell open" : "results-drawer-shell"}>
      <button
        type="button"
        className={running ? "results-drawer-tab running" : "results-drawer-tab"}
        onClick={onToggle}
        title={open ? "Hide dry-run results" : "View dry-run results"}
        aria-label={open ? "Hide dry-run results" : "View dry-run results"}
        aria-expanded={open}
      >
        <ResultsIcon />
      </button>
      <aside className="results-drawer" aria-hidden={!open}>
        <div className="results-drawer-header">
          <div className="section-title" style={{ margin: 0 }}>
            Results
          </div>
        </div>
        <div className="results-drawer-body">
          <RunResults result={result} running={running} />
        </div>
      </aside>
    </div>
  );
}
