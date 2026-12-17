import { Trash2, Unplug } from "lucide-react";
import { canConnect, catalog, operators, ports } from "./graph";
import styles from "./playground.module.css";

import type { EditorState } from "./useEditor";

export function NodeInspector({
  nodes,
  edges,
  selected,
  current,
  update,
  connect,
  removeNode,
  removeEdge,
  kind,
  config,
  label,
}: Pick<
  EditorState,
  | "nodes"
  | "edges"
  | "selected"
  | "current"
  | "update"
  | "connect"
  | "removeNode"
  | "removeEdge"
  | "kind"
  | "config"
  | "label"
>) {
  return (
    <>
      {current && (
        <section key={selected} className={styles.settings}>
          <div className={styles.heading}>
            <h2>{catalog[kind].name}</h2>
            <button
              type="button"
              className="danger"
              onClick={removeNode}
              aria-label="Delete node"
            >
              <Trash2 size={16} />
            </button>
          </div>
          <p>{catalog[kind].hint}</p>
          <label>
            Node name
            <input
              value={current.data.label}
              maxLength={46}
              onChange={(e) => update("label", e.target.value)}
            />
          </label>
          {kind === "manual" && (
            <label>
              Input JSON
              <textarea
                rows={5}
                value={config.json}
                onChange={(e) => update("json", e.target.value)}
              />
            </label>
          )}
          {"field" in config && (
            <label>
              Field
              <input
                value={config.field}
                onChange={(e) => update("field", e.target.value)}
              />
            </label>
          )}
          {"operator" in config && (
            <label>
              Operation
              <select
                value={config.operator}
                onChange={(e) => update("operator", e.target.value)}
              >
                {(kind === "math"
                  ? ["multiply", "add", "subtract"]
                  : ["gte", "lt", "equals"]
                ).map((op) => (
                  <option key={op} value={op}>
                    {operators[op]}{" "}
                    {
                      (
                        {
                          multiply: "Multiply",
                          add: "Add",
                          subtract: "Subtract",
                          gte: "At least",
                          lt: "Less than",
                          equals: "Equals",
                        } as Record<string, string>
                      )[op]
                    }
                  </option>
                ))}
              </select>
            </label>
          )}
          {"value" in config && (
            <label>
              Value
              <input
                value={config.value}
                onChange={(e) => update("value", e.target.value)}
              />
            </label>
          )}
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
                    {choices.length
                      ? "Choose a node…"
                      : "Add another node first"}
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
        </section>
      )}
    </>
  );
}
