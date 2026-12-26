import { Button, Input } from "@workflow/ui";
import { useReactFlow } from "@xyflow/react";
import { useState } from "react";
import { inspectRun } from "../../../lib/api/actions";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiQuery } from "../../../lib/query/useApi";
import { timeline } from "../../executions/run-timeline";
import { DataViewer } from "../data-viewer/DataViewer";
import {
  historySnapshot,
  previewExpression,
} from "../expressions/expression-preview";

export function DebugWatch({
  workflow,
  id,
  nodeKey,
}: {
  workflow: string;
  id: string;
  nodeKey: string;
}) {
  const flow = useReactFlow();
  const [watches, edit] = useState([{ id: 0, expr: "{{ $json }}" }]);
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
  const resolve = (expr: string) =>
    previewExpression(expr, nodeKey, [...snapshot.outputs.keys()], snapshot);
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
            onClick={() => {
              select(i);
              if (flow.getNode(node.id))
                void flow.fitView({
                  nodes: [{ id: node.id }],
                  maxZoom: 1,
                  duration: 200,
                });
            }}
          >
            {i + 1} · {node.label || node.id} · {attempt.status}
          </button>
        ))}
        <Button size="sm" variant="outline" onClick={() => select(-1)}>
          Paused input
        </Button>
      </nav>
      <section className="min-w-0 space-y-2">
        {watches.map(({ id, expr }) => {
          const watch = resolve(expr);
          return (
            <div key={id}>
              <label htmlFor={`watch-${id}`}>
                Watch at {node?.label || nodeKey}
              </label>
              <Input
                id={`watch-${id}`}
                value={expr}
                onChange={(e) =>
                  edit(
                    watches.map((w) =>
                      w.id === id ? { id, expr: e.target.value } : w,
                    ),
                  )
                }
                className="font-mono"
              />
              <pre className="max-h-32 overflow-auto bg-muted p-2">
                {watch.error ?? watch.text}
              </pre>
              {id !== 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => edit(watches.filter((w) => w.id !== id))}
                >
                  Remove watch
                </Button>
              )}
            </div>
          );
        })}
        <Button
          size="sm"
          variant="outline"
          disabled={watches.length >= 8}
          onClick={() =>
            edit([
              ...watches,
              { id: watches[watches.length - 1].id + 1, expr: "" },
            ])
          }
        >
          Add watch
        </Button>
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
