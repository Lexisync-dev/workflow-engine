import type { PlaygroundResult } from "@workflow/contracts";
import {
  Button,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import { ChevronDown, SquareTerminal } from "lucide-react";
import s from "./builder.module.css";
import type { Tile } from "./graph";
import { RunHistory } from "./RunHistory";
export function Results({
  workflowId,
  result,
  runId,
  refresh,
  retry,
  error,
  busy,
  close,
  nodes,
}: {
  result?: PlaygroundResult;
  workflowId?: string;
  runId?: string | null;
  refresh?: () => void;
  retry?: () => void;
  error: string;
  busy: boolean;
  close: () => void;
  nodes: Tile[];
}) {
  return (
    <section className={s.results} aria-label="Execution results">
      <div className={s.heading}>
        <h2>
          <SquareTerminal size={18} />
          Execution results
        </h2>
        {workflowId && <RunHistory workflowId={workflowId} />}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Collapse results"
          onClick={close}
        >
          <ChevronDown />
        </Button>
      </div>
      <div className={s.body} aria-live="polite">
        {busy ? (
          <div className={s.empty}>
            <Spinner />
            Sending request…
          </div>
        ) : error ? (
          <div role="alert" className="p-4 text-sm text-destructive">
            {error}{" "}
            {runId && (
              <Button size="sm" variant="outline" onClick={refresh}>
                Refresh status
              </Button>
            )}
          </div>
        ) : runId && !result ? (
          <div className={s.empty}>
            <Spinner />
            Checking worker run…
          </div>
        ) : result ? (
          <Tabs defaultValue="output" className="px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TabsList variant="line">
                <TabsTrigger value="output">Output</TabsTrigger>
                <TabsTrigger value="steps">
                  Steps ({result.attempts.length})
                </TabsTrigger>
              </TabsList>
              <span
                className="text-sm capitalize"
                title={runId ?? "Temporary preview"}
              >
                {runId ? `Run ${runId.slice(0, 8)}` : "Preview"} ·{" "}
                {result.status} · {result.durationMs} ms
              </span>
            </div>
            {retry && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                Delivery unconfirmed.
                <Button size="sm" variant="outline" onClick={retry}>
                  Retry delivery
                </Button>
              </div>
            )}
            {result.errorMessage && (
              <p className="text-sm text-destructive">{result.errorMessage}</p>
            )}
            <TabsContent value="output">
              {result.status === "queued" || result.status === "running" ? (
                <p className="flex items-center gap-2 text-sm">
                  <Spinner />
                  {result.status === "queued"
                    ? "Waiting for a worker…"
                    : "Worker is executing the workflow…"}
                </p>
              ) : (
                <pre>{JSON.stringify(result.output, null, 2)}</pre>
              )}
            </TabsContent>
            <TabsContent value="steps">
              {result.attempts.map((attempt) => (
                <details className="mb-2 text-sm" key={attempt.nodeKey}>
                  <summary className="cursor-pointer">
                    {nodes.find((node) => node.id === attempt.nodeKey)?.data
                      .label || attempt.nodeKey}{" "}
                    · {attempt.status}
                  </summary>
                  <pre>{JSON.stringify(attempt.output, null, 2)}</pre>
                </details>
              ))}
            </TabsContent>
          </Tabs>
        ) : (
          <div className={s.empty}>
            <SquareTerminal size={28} />
            <strong>No results yet</strong>
            <span>
              Test a draft or run a published workflow to see results.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
