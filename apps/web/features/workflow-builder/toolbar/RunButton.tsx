import { Button, Spinner } from "@workflow/ui";
import { Play, Square } from "lucide-react";
import s from "../builder.module.css";

export function RunButton({
  canRun,
  busy,
  starting,
  cancelling,
  activeRunId,
  start,
  cancel,
}: {
  canRun: boolean;
  busy: boolean;
  starting: boolean;
  cancelling: boolean;
  activeRunId?: string;
  start: () => void;
  cancel: () => void;
}) {
  // Keep one control mounted while dispatch, polling and cancellation settle.
  const stopping = !!activeRunId || cancelling;
  const pending = starting || cancelling;
  const Icon = stopping ? Square : Play;
  const label = cancelling
    ? "Cancelling…"
    : starting
      ? "Starting…"
      : stopping
        ? "Cancel run"
        : "Run";
  const title = activeRunId
    ? `Cancel run ${activeRunId.slice(0, 8)}. Completed work cannot be undone.`
    : pending
      ? label
      : canRun
        ? "Run published version on a worker"
        : "Save and publish before running";

  return (
    <Button
      className={s.runButton}
      variant={stopping ? "destructive" : "default"}
      aria-label={
        cancelling ? "Cancelling run" : stopping ? "Cancel run" : "Run workflow"
      }
      aria-busy={pending}
      title={title}
      disabled={busy || pending || (!stopping && !canRun)}
      onClick={stopping ? cancel : start}
    >
      {pending ? <Spinner /> : <Icon fill="currentColor" />}
      <span>{label}</span>
    </Button>
  );
}
