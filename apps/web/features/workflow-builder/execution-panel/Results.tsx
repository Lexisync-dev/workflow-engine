import type { PlaygroundResult } from "@workflow/contracts";
import {
  Button,
  Spinner,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import {
  ChartColumn,
  ChartGantt,
  ChevronDown,
  ChevronRight,
  History,
  RefreshCw,
  ScrollText,
  SquareTerminal,
  Timer,
} from "lucide-react";
import { useState } from "react";
import s from "../builder.module.css";
import { DataViewer } from "../data-viewer/DataViewer";
import { ContinueRun } from "../debugger/Breakpoints";
import { DebugWatch } from "../debugger/DebugWatch";
import { Glyph } from "../nodes/NodeGlyph";
import { useBuilderStore } from "../stores/useBuilderStore";
import x from "./execution.module.css";
import { type HistoryDispatch, RunHistory } from "./RunHistory";

const executionViews = [
  { value: "results", label: "Execution results", Icon: SquareTerminal },
  { value: "history", label: "History", Icon: History },
  { value: "logs", label: "Logs", Icon: ScrollText },
  { value: "traces", label: "Traces", Icon: ChartGantt },
  { value: "metrics", label: "Metrics", Icon: ChartColumn },
] as const;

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
      onValueChange={(next) => {
        const value = executionViews.find((view) => view.value === next)?.value;
        if (!value) return;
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
          {executionViews.map(({ value, label, Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              title={label}
              aria-label={label}
            >
              <Icon />
              {label}
            </TabsTrigger>
          ))}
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
          <Tabs defaultValue="output" className={x.results}>
            <div className={x.bar}>
              <TabsList aria-label="Result views" className={x.switcher}>
                <TabsTrigger value="output">Output</TabsTrigger>
                <TabsTrigger value="steps">
                  Steps ({result.attempts.length})
                </TabsTrigger>
              </TabsList>
              <div className={x.summary}>
                <span title={runId ?? "Temporary preview"}>
                  {runId ? `Run ${runId.slice(0, 8)}` : "Preview"}
                </span>
                <StatusBadge className={x.status} status={result.status} />
                <span>
                  <Timer size={13} />
                  {result.durationMs} ms
                </span>
              </div>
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
              {result.wait?.breakpoint && runId ? (
                <>
                  <ContinueRun
                    failure={result.wait.failure}
                    key={
                      runId + result.wait.nodeKey + String(result.wait.failure)
                    }
                    id={runId}
                    nodeKey={result.wait.nodeKey}
                  />
                  {workflowId && (
                    <DebugWatch
                      key={runId + result.wait.nodeKey}
                      id={runId}
                      workflow={workflowId}
                      nodeKey={result.wait.nodeKey}
                    />
                  )}
                </>
              ) : result.wait ? (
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
              ) : result.output === null ? (
                <p className={x.muted}>No output recorded.</p>
              ) : (
                <DataViewer
                  initial="JSON"
                  value={result.output}
                  label="workflow output"
                />
              )}
            </TabsContent>
            <TabsContent value="steps">
              {!result.attempts.length && (
                <p className={x.muted}>No steps recorded yet.</p>
              )}
              {result.attempts.map((attempt) => {
                const node = nodes.find((n) => n.id === attempt.nodeKey);
                const label = node?.data.label || attempt.nodeKey;
                return (
                  <details className={x.step} key={attempt.nodeKey}>
                    <summary>
                      <ChevronRight size={14} />
                      {node && <Glyph kind={node.data.kind} />}
                      <span title={label}>{label}</span>
                      <StatusBadge
                        className={x.status}
                        status={
                          attempt.handled ? "error handled" : attempt.status
                        }
                      />
                    </summary>
                    {attempt.output === null ? (
                      <p className={x.muted}>No recorded output</p>
                    ) : (
                      <DataViewer
                        initial="JSON"
                        value={attempt.output}
                        label={label}
                      />
                    )}
                  </details>
                );
              })}
            </TabsContent>
          </Tabs>
        ) : (
          <div className={s.empty}>
            <SquareTerminal size={21} />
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
