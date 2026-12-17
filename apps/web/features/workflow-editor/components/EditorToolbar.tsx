import { Play } from "lucide-react";
import type { EditorState } from "../hooks/useWorkflow";
import styles from "../playground.module.css";

export function EditorToolbar({
  nodes,
  name,
  busy,
  ready,
  dirty,
  version,
  worker,
  perform,
  persist,
  publish,
  execute,
  run,
}: Pick<
  EditorState,
  | "nodes"
  | "name"
  | "busy"
  | "ready"
  | "dirty"
  | "version"
  | "worker"
  | "perform"
  | "persist"
  | "publish"
  | "execute"
  | "run"
>) {
  return (
    <div className={styles.actions}>
      <button
        type="button"
        disabled={!ready || busy || !dirty || !name.trim()}
        className="outline"
        onClick={() => void perform(persist)}
      >
        Save
      </button>
      <button
        type="button"
        disabled={busy || dirty || !version || version.published}
        className="outline"
        onClick={() => void perform(publish)}
      >
        Publish
      </button>
      <button
        type="button"
        disabled={busy || !nodes.length || worker.pending}
        onClick={run}
      >
        Test workflow
      </button>
      <button
        type="button"
        className="primary"
        disabled={busy || dirty || !version?.published || worker.pending}
        onClick={() => void perform(execute)}
      >
        <Play size={15} fill="currentColor" />
        {worker.pending ? "Running…" : "Run workflow"}
      </button>
    </div>
  );
}
