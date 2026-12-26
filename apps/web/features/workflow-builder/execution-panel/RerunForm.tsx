import type { RunDetail } from "@workflow/contracts";
import {
  Button,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@workflow/ui";
import { Play } from "lucide-react";
import { useId, useState } from "react";
import { rerunRequest } from "../../../lib/executions/rerun-input";
import s from "./history.module.css";

export function RerunForm({
  run,
  busy,
  close,
  submit,
}: {
  run: RunDetail;
  busy: boolean;
  close: () => void;
  submit: (inputText?: string) => void;
}) {
  const [original] = useState(() => JSON.stringify(run.input, null, 2));
  const [text, setText] = useState(original);
  const [mode, setMode] = useState("same");
  const errorId = useId();
  const edited = mode === "edit" ? text : undefined;
  const request = rerunRequest(edited);
  const error = "error" in request ? request.error : null;
  return (
    <form
      className={s.rerun}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && !error) submit(edited);
      }}
    >
      <strong>Rerun version {run.versionNo} from the trigger</strong>
      <p className={s.meta}>
        A new run can repeat external actions. The original run and workflow
        stay unchanged.
      </p>
      <Tabs value={mode} onValueChange={setMode}>
        <TabsList aria-label="Rerun input">
          <TabsTrigger disabled={busy} value="same">
            Same input
          </TabsTrigger>
          <TabsTrigger disabled={busy} value="edit">
            Edit input
          </TabsTrigger>
        </TabsList>
        <TabsContent value="same">
          <pre>{original}</pre>
        </TabsContent>
        <TabsContent value="edit">
          <Textarea
            aria-label="Modified input JSON"
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            className="min-h-28 font-mono text-xs"
            spellCheck={false}
            disabled={busy}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {error && (
            <p id={errorId} role="alert" className={s.error}>
              {error}
            </p>
          )}
        </TabsContent>
      </Tabs>
      <div className={s.runActions}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={close}
        >
          Close
        </Button>
        <Button type="submit" size="sm" disabled={busy || !!error}>
          {busy ? <Spinner /> : <Play />}
          {busy ? "Starting…" : "Start rerun"}
        </Button>
      </div>
    </form>
  );
}
