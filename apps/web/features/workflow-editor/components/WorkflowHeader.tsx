import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { library } from "../actions";
import type { EditorState } from "../hooks/useWorkflow";
import styles from "../playground.module.css";
import { EditorToolbar } from "./EditorToolbar";

export function WorkflowHeader({
  direct,
  nodes,
  name,
  rename,
  version,
  entries,
  setEntries,
  dirty,
  busy,
  ready,
  saved,
  worker,
  perform,
  open,
  persist,
  publish,
  execute,
  run,
}: Pick<
  EditorState,
  | "direct"
  | "nodes"
  | "name"
  | "rename"
  | "version"
  | "entries"
  | "setEntries"
  | "dirty"
  | "busy"
  | "ready"
  | "saved"
  | "worker"
  | "perform"
  | "open"
  | "persist"
  | "publish"
  | "execute"
  | "run"
>) {
  return (
    <div className={styles.bar}>
      <Link
        href={direct ? "/workflows" : "/"}
        aria-label={direct ? "Back to workflows" : "Back to editor"}
      >
        <ArrowLeft size={19} />
      </Link>
      <div className={styles.identity}>
        <input
          aria-label="Workflow name"
          maxLength={120}
          value={name}
          disabled={busy || !ready}
          onChange={(e) => {
            rename(e.target.value);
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
      <EditorToolbar
        {...{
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
        }}
      />
    </div>
  );
}
