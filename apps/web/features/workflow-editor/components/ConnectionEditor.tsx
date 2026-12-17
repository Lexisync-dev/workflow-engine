import { Unplug } from "lucide-react";
import type { EditorState } from "../hooks/useWorkflow";
import { canConnect, ports } from "../utils/graph";

export function ConnectionEditor({
  nodes,
  edges,
  selected,
  kind,
  connect,
  label,
  removeEdge,
}: Pick<
  EditorState,
  "nodes" | "edges" | "selected" | "kind" | "connect" | "label" | "removeEdge"
>) {
  return (
    <>
      {" "}
      {ports(kind).map((port) => {
        const choices = nodes.filter((n) =>
          canConnect(nodes, edges, selected, n.id, port),
        );
        return (
          <label key={port}>
            Connect {port === "out" ? "output" : port} to
            <select
              value=""
              onChange={(e) => connect(selected, e.target.value, port)}
            >
              <option value="">
                {choices.length ? "Choose a node…" : "Add another node first"}
              </option>
              {choices.map((n) => (
                <option key={n.id} value={n.id}>
                  {label(n.id)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {edges
        .filter((e) => e.source === selected || e.target === selected)
        .map((e) => (
          <button
            type="button"
            key={e.id}
            onClick={() => removeEdge(e.id)}
            title="Remove connection"
          >
            <span>
              {label(e.source)} ({e.sourceHandle}) → {label(e.target)}
            </span>
            <Unplug size={15} />
          </button>
        ))}
    </>
  );
}
