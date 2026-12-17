import type { RunDetail } from "@workflow/contracts";
import { Play } from "lucide-react";
import { useState } from "react";
import styles from "../history.module.css";

export function RerunForm({
  run,
  busy,
  back,
  submit,
}: {
  run: RunDetail;
  busy: boolean;
  back: () => void;
  submit: (text?: string) => void;
}) {
  const initial = JSON.stringify(run.input, null, 2);
  const [text, setText] = useState(initial);
  const [invalid, setInvalid] = useState("");
  return (
    <form
      className={styles.rerun}
      onSubmit={(event) => {
        event.preventDefault();
        try {
          const value = JSON.parse(text);
          if (!value || typeof value !== "object" || Array.isArray(value)) {
            setInvalid("Use a JSON object for the trigger input.");
            return;
          }
        } catch {
          setInvalid("Enter valid JSON. Check the quotes, commas and braces.");
          return;
        }
        setInvalid("");
        submit(text === initial ? undefined : text);
      }}
    >
      <small>
        Run {run.id.slice(0, 8)} · Version {run.versionNo}
      </small>
      <h3>Rerun workflow</h3>
      <p>
        Start from the manual trigger with the same input or edit it below.
        Changes apply only to this new run.
      </p>
      <div className={styles.line}>
        <label htmlFor="rerun-input">Trigger input (JSON)</label>
        <button
          type="button"
          disabled={busy || text === initial}
          onClick={() => {
            setText(initial);
            setInvalid("");
          }}
        >
          Reset input
        </button>
      </div>
      <textarea
        id="rerun-input"
        spellCheck={false}
        value={text}
        disabled={busy}
        aria-invalid={!!invalid}
        onChange={(event) => {
          setText(event.target.value);
          setInvalid("");
        }}
      />
      {invalid && <p role="alert">{invalid}</p>}
      <div className={styles.line}>
        <button
          className="outline"
          disabled={busy}
          type="button"
          onClick={back}
        >
          Back
        </button>
        <button className="primary" disabled={busy} type="submit">
          <Play size={15} />
          {text === initial ? "Run with same input" : "Run with edited input"}
        </button>
      </div>
    </form>
  );
}
