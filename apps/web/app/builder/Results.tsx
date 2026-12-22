import type { PlaygroundResult } from "@workflow/contracts";
import {
  Button,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import {
  ChartColumn,
  ChartGantt,
  ChevronDown,
  History,
  RefreshCw,
  ScrollText,
  SquareTerminal,
} from "lucide-react";
import { useState } from "react";
import s from "./builder.module.css";
import { type HistoryDispatch, RunHistory } from "./RunHistory";
import { useBuilderStore } from "./useBuilderStore";
export function Results({
  onHistoryDispatch,
  workflowId,
  panelOpen,
  onFirstHistoryOpen,
  result,
  runId,
  refresh,
  retry,
  error,
  busy,
  close,
}: {
  onHistoryDispatch: HistoryDispatch;
  result?: PlaygroundResult;
  workflowId?: string;
  panelOpen: boolean;
  onFirstHistoryOpen: () => void;
  runId?: string | null;
  refresh?: () => void;
  retry?: () => void;
  error: string;
  busy: boolean;
  close: () => void;
}) {
  const view = useBuilderStore((s) => s.view);
  const onViewChange = useBuilderStore((s) => s.actions.setView);
  const nodes = useBuilderStore((s) => s.nodes);
  const [historyKey, setHistoryKey] = useState(view === "results" ? 0 : 1);
  return (
    <Tabs
      className={s.results}
      value={view}
      onValueChange={(value) => {
        if (
          value !== "results" &&
          value !== "history" &&
          value !== "logs" &&
          value !== "traces" &&
          value !== "metrics"
        )
          return;
        if (value !== "results" && !historyKey) {
          setHistoryKey(1);
          onFirstHistoryOpen();
        }
        onViewChange(value);
      }}
    >
      <div className={s.heading}>
        <TabsList
          variant="line"
          aria-label="Execution views"
          className={s.views}
        >
          <TabsTrigger value="results">
            <SquareTerminal />
            Execution results
          </TabsTrigger>
          <TabsTrigger value="history">
            <History />
            History
          </TabsTrigger>
          <TabsTrigger value="logs">
            <ScrollText />
            Logs
          </TabsTrigger>
          <TabsTrigger value="traces">
            <ChartGantt />
            Traces
          </TabsTrigger>
          <TabsTrigger value="metrics">
            <ChartColumn />
            Metrics
          </TabsTrigger>
        </TabsList>
        {view === "history" && workflowId && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh history"
            title="Refresh history"
            onClick={() => setHistoryKey((n) => n + 1)}
          >
            <RefreshCw />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Collapse results"
          onClick={close}
        >
          <ChevronDown />
        </Button>
      </div>
      <TabsContent
        forceMount
        value="results"
        className={s.body}
        aria-live="polite"
      >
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
              {result.wait ? (
                <p className="text-sm">
                  Waiting until{" "}
                  <time dateTime={result.wait.resumeAt}>
                    {new Date(result.wait.resumeAt).toLocaleString(undefined, {
                      timeZoneName: "short",
                    })}
                  </time>
                </p>
              ) : result.status === "queued" || result.status === "running" ? (
                <p className="flex items-center gap-2 text-sm">
                  <Spinner />
                  {result.status === "queued"
                    ? "Waiting for a worker…"
                    : "Worker is executing the workflow…"}
                </p>
              ) : result.status === "cancelled" ? (
                <p className="text-sm text-muted-foreground">
                  Run cancelled. Open History to inspect recorded steps.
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
                    · {attempt.handled ? "error handled" : attempt.status}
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
      </TabsContent>
      <TabsContent
        forceMount
        value={view === "results" ? "history" : view}
        className={s.history}
      >
        {!workflowId ? (
          <div className={s.empty}>
            Save this workflow to start tracking worker runs.
          </div>
        ) : (
          historyKey > 0 && (
            <RunHistory
              key={historyKey}
              onHistoryDispatch={onHistoryDispatch}
              workflowId={workflowId}
              active={view !== "results" && panelOpen}
              diagnostic={
                view === "results" || view === "history" ? undefined : view
              }
              initialRunId={view === "history" ? undefined : runId}
            />
          )
        )}
      </TabsContent>
    </Tabs>
  );
}
