import { useState } from "react";
import type { FolderNode } from "../types";

type LoadChildren = (folderId: string) => Promise<FolderNode[]>;

function FolderRow({
  node,
  depth,
  loadChildren,
}: {
  node: FolderNode;
  depth: number;
  loadChildren?: LoadChildren;
}) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lazyChildren, setLazyChildren] = useState<FolderNode[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const children = lazyChildren ?? node.children;
  const expandable =
    children.length > 0 || (Boolean(node.has_children) && loadChildren !== undefined);

  const toggle = async () => {
    if (!expandable) return;
    const next = !expanded;
    setExpanded(next);
    if (next && children.length === 0 && node.has_children && loadChildren && !loading) {
      setLoading(true);
      setLoadError(null);
      try {
        setLazyChildren(await loadChildren(node.id));
      } catch (e) {
        setExpanded(false);
        setLoadError(e instanceof Error ? e.message : "Failed to load subfolders");
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <li>
      <div
        className={expandable ? "folder-row folder-row-expandable" : "folder-row"}
        style={{ paddingLeft: depth * 16 }}
        onClick={toggle}
        role={expandable ? "button" : undefined}
      >
        <span className={expandable ? "folder-caret" : "folder-caret folder-caret-empty"}>
          {expandable ? (expanded ? "\u25BE" : "\u25B8") : "\u2022"}
        </span>
        <span className="fname">{node.name}</span>
        <span className="fcount">
          {node.total}
          {node.unread > 0 ? ` (${node.unread} unread)` : ""}
        </span>
        {loading && <span className="fcount">loading...</span>}
      </div>
      {loadError && (
        <div className="folder-load-error" style={{ paddingLeft: depth * 16 + 22 }}>
          {loadError}
        </div>
      )}
      {expanded && children.length > 0 && (
        <ul>
          {children.map((c) => (
            <FolderRow key={c.id} node={c} depth={depth + 1} loadChildren={loadChildren} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function FolderTree({
  folders,
  loadChildren,
}: {
  folders: FolderNode[];
  loadChildren?: LoadChildren;
}) {
  if (!folders.length) return <p className="muted">No folders.</p>;
  return (
    <ul className="tree">
      {folders.map((f) => (
        <FolderRow key={f.id} node={f} depth={0} loadChildren={loadChildren} />
      ))}
    </ul>
  );
}
