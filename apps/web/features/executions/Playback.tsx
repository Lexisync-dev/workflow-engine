import "@xyflow/react/dist/style.css";
import type { RunDetail, WorkspaceRun } from "@workflow/contracts";
import { Button } from "@workflow/ui";
import {
  Background,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { useEffect, useState } from "react";
import { useApiQuery } from "../../lib/api/useApi";
import { versionSnapshot } from "../workflow-builder/actions";
import { JsonBlock } from "../workflow-builder/data-viewer/JsonBlock";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { frame, timeline } from "./run-timeline";

export function Playback({
  run,
  detail,
}: {
  run: WorkspaceRun;
  detail: RunDetail;
}) {
  const [open, setOpen] = useState(false);
  const graph = useApiQuery(
    ["playback", run.workflowId, run.versionId],
    () => versionSnapshot(run.workflowId, run.versionId),
    { enabled: open, gcTime: 0 },
  );
  const [cursor, move] = useState(() => timeline(detail).length - 1);
  const { steps, current, states, traversed } = frame(detail, cursor);
  const [playing, play] = useState(false);
  const [delay, speed] = useState(1000);
  useEffect(() => {
    if (!playing || !open) return;
    if (cursor >= steps.length - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => move((i) => i + 1), delay);
    return () => clearTimeout(timer);
  }, [playing, cursor, delay, open, steps.length]);
  if (!steps.length) return null;
  const failure = steps.findLastIndex(
    (step) => step.node.id === detail.failedNode,
  );
  return (
    <section className="mb-3 border-b pb-3">
      <Button
        size="sm"
        variant="outline"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide playback" : "Replay recorded steps"}
      </Button>
      {open && (
        <div className="mt-3 space-y-3">
          {graph.error && (
            <p role="alert">Could not load the published graph.</p>
          )}
          {graph.isPending && <p role="status">Loading graph…</p>}
          {graph.data && graph.data.versionNo === detail.versionNo && (
            <ReactFlowProvider>
              <div className="h-64 overflow-hidden rounded-lg border bg-muted">
                <ReactFlow
                  fitView
                  nodesDraggable={false}
                  nodesConnectable={false}
                  elementsSelectable={false}
                  deleteKeyCode={null}
                  minZoom={0.06}
                  maxZoom={2}
                  nodes={graph.data.nodes.map((n) => ({
                    id: n.id,
                    position: { x: n.x, y: n.y },
                    sourcePosition: Position.Right,
                    targetPosition: Position.Left,
                    style: {
                      width: 186,
                      background: "var(--card)",
                      color: "var(--foreground)",
                      borderRadius: 12,
                      border: `2px solid ${n.id === current.node.id ? "var(--primary)" : states.get(n.id) === "failed" ? "var(--destructive)" : "var(--border)"}`,
                      opacity: states.get(n.id) === "skipped" ? 0.45 : 1,
                    },
                    data: {
                      label: (
                        <span className="flex items-center gap-2 text-left">
                          <Glyph kind={n.kind} />
                          <span className="truncate">
                            {n.label || n.id}
                            <small className="block">{states.get(n.id)}</small>
                          </span>
                        </span>
                      ),
                    },
                  }))}
                  edges={graph.data.edges.map(
                    ({ source, target, sourcePort, targetPort }) => ({
                      id: JSON.stringify([
                        source,
                        target,
                        sourcePort,
                        targetPort,
                      ]),
                      source,
                      target,
                      style: traversed(source, sourcePort, target)
                        ? { stroke: "var(--primary)", strokeWidth: 3 }
                        : {
                            stroke: "var(--muted-foreground)",
                            strokeDasharray: "5 5",
                            opacity: 0.4,
                          },
                    }),
                  )}
                  onNodeClick={(_, n) => {
                    const index = steps.findLastIndex(
                      (s) => s.node.id === n.id,
                    );
                    if (index >= 0) move(index);
                  }}
                >
                  <Background />
                </ReactFlow>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={cursor === 0}
                  onClick={() => move(cursor - 1)}
                >
                  Previous
                </Button>
                {cursor + 1} / {steps.length}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={cursor === steps.length - 1}
                  onClick={() => move(cursor + 1)}
                >
                  Next
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (!playing && cursor >= steps.length - 1) move(0);
                    play(!playing);
                  }}
                >
                  {playing ? "Pause" : "Play"}
                </Button>
                <select
                  aria-label="Playback speed"
                  className="bg-background text-xs"
                  value={delay}
                  onChange={(e) => speed(Number(e.target.value))}
                >
                  {[0.5, 1, 2, 4].map((v) => (
                    <option key={v} value={1000 / v}>
                      {v}×
                    </option>
                  ))}
                </select>
                <Focus id={current.node.id} playing={playing} />
                {failure >= 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => move(failure)}
                  >
                    Jump to failure
                  </Button>
                )}
              </div>
            </ReactFlowProvider>
          )}
          <p className="text-sm">
            {current.node.label || current.node.id} · Attempt{" "}
            {current.attempt.attempt} · {current.attempt.status}
            {current.node.reusedFrom ? " (reused)" : ""}
          </p>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {[
              ["Input", current.node.inputs],
              ["Output", current.attempt.output],
            ].map(([label, value]) => (
              <div className="min-w-0" key={String(label)}>
                <h3 className="text-sm font-medium">{String(label)}</h3>
                <JsonBlock value={value} label={String(label)} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
function Focus({ id, playing }: { id: string; playing: boolean }) {
  const flow = useReactFlow();
  useEffect(() => {
    if (playing)
      void flow.fitView({ nodes: [{ id }], maxZoom: 1, duration: 150 });
  }, [id, flow, playing]);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => void flow.fitView({ nodes: [{ id }], maxZoom: 1 })}
    >
      Focus step
    </Button>
  );
}
