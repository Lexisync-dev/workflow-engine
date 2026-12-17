import { ArrowLeft, Play } from "lucide-react";
import Link from "next/link";
import { library } from "./actions";
import styles from "./playground.module.css";

import type { EditorState } from "./useEditor";

export function EditorHeader({
  nodes,
  name,
  setName,
  version,
  entries,
  setEntries,
  dirty,
  busy,
  ready,
  saved,
  worker,
  changed,
  perform,
  open,
  persist,
  publish,
  execute,
  run,
}: Pick<
  EditorState,
  | "nodes"
  | "name"
  | "setName"
  | "version"
  | "entries"
  | "setEntries"
  | "dirty"
  | "busy"
  | "ready"
  | "saved"
  | "worker"
  | "changed"
  | "perform"
  | "open"
  | "persist"
  | "publish"
  | "execute"
  | "run"
>) {
  return (
    <div className={styles.bar}>
      <Link href="/" aria-label="Back to editor">
        <ArrowLeft size={19} />
      </Link>
      <div className={styles.identity}>
        <input
          aria-label="Workflow name"
          maxLength={120}
          value={name}
          disabled={busy || !ready}
          onChange={(e) => {
            setName(e.target.value);
            changed();
          }}
        />
        <small aria-live="polite">
          {dirty
            ? version
              ? "Unsaved changes"
              : saved
                ? "Local draft"
                : "Unsaved draft"
            : version &&
              `${version.published ? "Published" : "Saved draft"} · v${version.versionNo}`}
        </small>
      </div>
      <select
        aria-label="Open saved workflow"
        value=""
        disabled={busy || !ready}
        onChange={(e) => void open(e.target.value)}
        onFocus={() =>
          void library()
            .then((items) => {
              if (Array.isArray(items)) setEntries(items);
            })
            .catch(() => {})
        }
      >
        <option value="" disabled>
          Open saved…
        </option>
        {entries.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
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
    </div>
  );
}
