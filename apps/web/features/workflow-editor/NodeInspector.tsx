import type { NodeProperty } from "@workflow/node-definitions";
import { Trash2, Unplug } from "lucide-react";
import { canConnect, catalog, ports } from "./graph";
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
  const properties: readonly NodeProperty[] = catalog[kind].properties;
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
          {properties.map(({ key, label, multiline, options }) => (
            <label key={key} htmlFor={`config-${key}`}>
              {label}
              {options ? (
                <select
                  id={`config-${key}`}
                  value={config[key]}
                  onChange={(e) => update(key, e.target.value)}
                >
                  {Object.entries(options).map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              ) : multiline ? (
                <textarea
                  rows={5}
                  id={`config-${key}`}
                  value={config[key]}
                  onChange={(e) => update(key, e.target.value)}
                />
              ) : (
                <input
                  id={`config-${key}`}
                  value={config[key]}
                  onChange={(e) => update(key, e.target.value)}
                />
              )}
            </label>
          ))}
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
