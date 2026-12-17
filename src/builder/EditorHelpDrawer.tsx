import { Button } from "../components/ui";

type Props = {
  open: boolean;
  onClose: () => void;
};

export function EditorHelpDrawer({ open, onClose }: Props) {
  return (
    <>
      <div
        className={open ? "help-drawer-backdrop open" : "help-drawer-backdrop"}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside className={open ? "help-drawer open" : "help-drawer"} aria-hidden={!open}>
        <div className="help-drawer-header spread">
          <div className="section-title" style={{ margin: 0 }}>
            How to
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <section className="help-section">
          <h4>Getting started</h4>
          <p>
            Drag nodes from the palette onto the canvas. Connect the right handle of one node to the
            left handle of the next. Configure the selected node in the right panel, then Save and
            Run dry-run.
          </p>
        </section>

        <section className="help-section">
          <h4>Connecting nodes</h4>
          <p>
            Edges define execution order. Data moves through a shared run context: later nodes read
            what earlier nodes wrote (messages, classifications, digests, and so on).
          </p>
        </section>

        <section className="help-section">
          <h4>Connection rules</h4>
          <p>
            Handles are typed, so only compatible ports connect: pipeline outputs (right) go to
            pipeline inputs (left); a <strong>Model</strong> only wires into an AI hub&apos;s{" "}
            <strong>model</strong> port, and tools into its <strong>tools</strong> port. Invalid
            drags (wrong type, feeding a trigger, self-loops, or loops in the graph) are refused as
            you draw them. Whole-flow issues appear in a panel above the canvas:{" "}
            <strong>errors</strong> (red) block Save and Run until fixed; <strong>warnings</strong>{" "}
            (yellow) are advisory.
          </p>
        </section>

        <section className="help-section">
          <h4>Parallel and Join</h4>
          <p>
            Use a <strong>Parallel</strong> node to fork into concurrent branches. Wire each branch
            handle to a separate path, then bring those paths into a <strong>Join</strong> node.
            Branches run at the same time with cloned context; Join merges results before continuing.
          </p>
        </section>

        <section className="help-section">
          <h4>Loop</h4>
          <p>
            Use a <strong>Loop</strong> to run a path once per item coming in from the previous
            node. Wire the <strong>body</strong> handle through the steps for one item. When every
            item is done, execution continues from the <strong>done</strong> handle.
          </p>
        </section>

        <section className="help-section">
          <h4>AI hub, RAG, and tools</h4>
          <p>
            Use <strong>Embed inbox</strong> to build persistent RAG collections (Templates → RAG).
            On the <strong>AI hub</strong>, pick up to two collections in the config panel, wire a{" "}
            <strong>Model</strong> (or set the fallback), and optionally attach tool nodes on the
            bottom ports. Flow still enters on the left and exits on the right.
          </p>
        </section>

        <section className="help-section">
          <h4>Dry-run Input / Output</h4>
          <p>
            After a dry-run, select any node to inspect its Input snapshot (what it saw) and Output
            (what it produced) in the config panel - similar to inspecting item data on a workflow
            node.
          </p>
        </section>

        <section className="help-section">
          <h4>Tips</h4>
          <ul>
            <li>Start with a Trigger (or Scheduler) so the flow has messages to work with.</li>
            <li>Search the palette by name or description; categories collapse for a cleaner list.</li>
            <li>Fork an official flow from CCAIS Templates in the sidebar into your workspace or a team.</li>
            <li>Share flows to a team from Teams in the sidebar so collaborators can contribute.</li>
            <li>Dry-run never sends or moves real mail - file and reply actions are simulated.</li>
          </ul>
        </section>
      </aside>
    </>
  );
}
