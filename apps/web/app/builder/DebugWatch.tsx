import { Button, Input } from "@workflow/ui";
import { useState } from "react";
import { useApiQuery } from "../../lib/api/useApi";
import { timeline } from "../executions/run-timeline";
import { inspectRun } from "./actions";
import { DataViewer } from "./DataViewer";
import { historySnapshot, previewExpression } from "./expression-preview";
import { workflowKeys } from "./query-keys";

export function DebugWatch({
  workflow,
  id,
  nodeKey,
}: {
  workflow: string;
  id: string;
  nodeKey: string;
}) {
  const [expr, edit] = useState("{{ $json }}");
  const [index, select] = useState(-1);
  const query = useApiQuery(
    workflowKeys.detail(workflow, id),
    () => inspectRun(workflow, id),
    { gcTime: 0, refetchOnMount: "always" },
  );
  const run = query.data;
  if (!run || run.wait?.nodeKey !== nodeKey)
    return query.error ? (
      <Button onClick={() => void query.refetch()}>Retry inspection</Button>
    ) : (
      <p>Loading checkpoint…</p>
    );
  const steps = timeline(run),
    snapshot = historySnapshot(run);
  const node = run.nodes.find((n) => n.id === nodeKey);
  if (node?.kind === "manual") snapshot.inputs.set(nodeKey, run.input);
  const watch = previewExpression(
    expr,
    nodeKey,
    [...snapshot.outputs.keys()],
    snapshot,
  );
  const current = steps[index];
  return (
    <div className="grid gap-3 py-3 text-xs sm:grid-cols-[minmax(8rem,1fr)_3fr]">
      <nav aria-label="Recorded attempts" className="max-h-64 overflow-auto">
        {steps.map(({ node, attempt }, i) => (
          <button
            type="button"
            key={`${node.id}:${attempt.attempt}`}
            aria-pressed={index === i}
            className="block w-full truncate rounded px-2 py-1 text-left hover:bg-muted aria-pressed:bg-secondary"
            onClick={() => select(i)}
          >
            {i + 1} · {node.label || node.id} · {attempt.status}
          </button>
        ))}
        <Button size="sm" variant="outline" onClick={() => select(-1)}>
          Paused input
        </Button>
      </nav>
      <section className="min-w-0 space-y-2">
        <label htmlFor="watch">Watch at {node?.label || nodeKey}</label>
        <Input
          id="watch"
          value={expr}
          onChange={(e) => edit(e.target.value)}
          className="font-mono"
        />
        <pre className="max-h-32 overflow-auto bg-muted p-2">
          {watch.error ?? watch.text}
        </pre>
        <DataViewer
          initial="JSON"
          label="Recorded data"
          value={
            current
              ? { inputs: current.node.inputs, attempt: current.attempt }
              : node?.inputs.length
                ? node.inputs
                : run.input
          }
        />
      </section>
    </div>
  );
}
