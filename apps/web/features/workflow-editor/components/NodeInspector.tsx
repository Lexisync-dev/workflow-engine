import type { NodeProperty } from "@workflow/node-definitions";
import { Trash2 } from "lucide-react";
import type { EditorState } from "../hooks/useWorkflow";
import styles from "../playground.module.css";
import { catalog } from "../utils/graph";
import { ConnectionEditor } from "./ConnectionEditor";
import { ExpressionField } from "./ExpressionField";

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
          {properties.map(
            ({ key, label: propertyLabel, multiline, options }) =>
              key === "value" && config.valueMode === "expression" ? (
                <ExpressionField
                  key={key}
                  {...{ nodes, edges, selected, config, update, label }}
                />
              ) : (
                <label key={key} htmlFor={`config-${key}`}>
                  {propertyLabel}
                  {options ? (
                    <select
                      id={`config-${key}`}
                      value={
                        config[key] ?? (key === "valueMode" ? "fixed" : "")
                      }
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
              ),
          )}
          <ConnectionEditor
            {...{ nodes, edges, selected, kind, connect, label, removeEdge }}
          />{" "}
        </section>
      )}
    </>
  );
}
