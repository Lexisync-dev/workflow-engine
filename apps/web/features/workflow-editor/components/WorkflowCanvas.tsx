import { Background, Controls, MarkerType, ReactFlow } from "@xyflow/react";
import { History, Plus, Workflow } from "lucide-react";
import Link from "next/link";
import type { EditorState } from "../hooks/useWorkflow";
import { fitOptions } from "../hooks/useWorkflow";
import { BaseNode } from "../nodes/BaseNode";
import styles from "../playground.module.css";
import { type Tile, usedEdge } from "../utils/graph";

const nodeTypes = { tile: BaseNode };
export function WorkflowCanvas({
  nodes,
  onNodesChange,
  edges,
  onEdgesChange,
  selected,
  select,
  version,
  setHistory,
  error,
  ready,
  vertical,
  worker,
  result,
  attempt,
  changed,
  direct,
  reset,
  add,
  connect,
}: Pick<
  EditorState,
  | "nodes"
  | "onNodesChange"
  | "edges"
  | "onEdgesChange"
  | "selected"
  | "select"
  | "version"
  | "setHistory"
  | "error"
  | "ready"
  | "vertical"
  | "worker"
  | "result"
  | "attempt"
  | "changed"
  | "direct"
  | "reset"
  | "add"
  | "connect"
>) {
  return (
    <div className={styles.canvas}>
      <div className={styles.toolbar}>
        {direct ? (
          <Link href="/playground">Open playground</Link>
        ) : (
          <>
            {" "}
            <button type="button" onClick={() => reset(false)}>
              <Plus size={16} />
              New
            </button>
            <button type="button" onClick={() => reset(true)}>
              <Workflow size={16} />
              Load example
            </button>
          </>
        )}{" "}
        <button
          type="button"
          disabled={!version}
          title={
            version
              ? "Execution history"
              : "Save a workflow to view its history"
          }
          onClick={() => setHistory(true)}
        >
          <History size={16} />
          History
        </button>
      </div>
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
      {ready && (
        <ReactFlow<Tile>
          key={String(vertical)}
          nodes={nodes.map((n) => ({
            ...n,
            data: {
              ...n.data,
              vertical,
              active: n.id === selected,
              status:
                attempt(n.id)?.status ??
                (result && !worker.pending ? "skipped" : "idle"),
            },
          }))}
          edges={edges.map((e) => {
            const color = usedEdge(result, e)
              ? "#07966e"
              : result
                ? "#c4cad6"
                : "#8670df";
            return {
              ...e,
              style: { stroke: color, strokeWidth: 2 },
              markerEnd: { type: MarkerType.ArrowClosed, color },
              animated: worker.pending,
            };
          })}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={fitOptions}
          minZoom={0.12}
          onNodesChange={(changes) => {
            if (changes.getByType("position").some((c) => c.position))
              changed();
            onNodesChange(changes);
          }}
          onEdgesChange={onEdgesChange}
          onDelete={changed}
          onConnect={({ source, target, sourceHandle }) =>
            connect(source, target, sourceHandle ?? "out")
          }
          onNodeClick={(_, n) => select(n.id)}
          onPaneClick={() => select("")}
          deleteKeyCode={["Backspace", "Delete"]}
        >
          <Background gap={20} color="#cbd1df" />
          <Controls showInteractive={false} />
        </ReactFlow>
      )}
      {!nodes.length && ready && (
        <div className={styles.empty}>
          <button
            type="button"
            className="outline"
            onClick={() => add("manual")}
          >
            <Plus />
            Add manual trigger
          </button>
        </div>
      )}
    </div>
  );
}
