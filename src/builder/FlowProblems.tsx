import type { FlowProblem } from "./validateFlow";

interface Props {
  problems: FlowProblem[];
  onSelectNode: (id: string) => void;
}

export function FlowProblems({ problems, onSelectNode }: Props) {
  if (!problems.length) return null;

  const errors = problems.filter((p) => p.severity === "error");
  const warnings = problems.filter((p) => p.severity === "warning");

  return (
    <div className="flow-problems" role="region" aria-label="Flow problems">
      <div className="flow-problems-head">
        {errors.length > 0 && (
          <span className="flow-problems-count is-error">
            {errors.length} error{errors.length > 1 ? "s" : ""}
          </span>
        )}
        {warnings.length > 0 && (
          <span className="flow-problems-count is-warn">
            {warnings.length} warning{warnings.length > 1 ? "s" : ""}
          </span>
        )}
        {errors.length > 0 && (
          <span className="flow-problems-hint">Fix errors to save or run.</span>
        )}
      </div>
      <ul className="flow-problems-list">
        {[...errors, ...warnings].map((p, i) => {
          const target = p.nodeIds[0];
          return (
            <li key={`${p.code}-${i}`} className={`flow-problem is-${p.severity}`}>
              <span className="flow-problem-dot" aria-hidden />
              {target ? (
                <button
                  type="button"
                  className="flow-problem-msg linkish"
                  onClick={() => onSelectNode(target)}
                  title="Show the affected node"
                >
                  {p.message}
                </button>
              ) : (
                <span className="flow-problem-msg">{p.message}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
