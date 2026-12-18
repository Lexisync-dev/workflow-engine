import {
  ExpressionError,
  expressionSuggestions,
  validateExpression,
} from "@workflow/expressions";
import { DirectedGraph } from "@workflow/graph";
import { useRef } from "react";
import type { EditorState } from "../hooks/useWorkflow";
import styles from "../playground.module.css";

export function ExpressionField({
  nodes,
  edges,
  selected,
  config,
  update,
  label,
}: Pick<
  EditorState,
  "nodes" | "edges" | "selected" | "config" | "update" | "label"
>) {
  const field = useRef<HTMLTextAreaElement>(null);
  const ancestors = new DirectedGraph(
    nodes.map((n) => n.id),
    edges.map(({ source, target, sourceHandle }) => ({
      source,
      target,
      sourcePort: sourceHandle ?? "out",
    })),
  ).ancestors(selected);
  const options = expressionSuggestions(
    ancestors.map((id) => ({ id, label: label(id) })),
  );
  let error = "";
  try {
    validateExpression(config.value, ancestors);
  } catch (e) {
    if (!(e instanceof ExpressionError)) throw e;
    error = e.message;
  }
  function insert(reference: string) {
    const input = field.current;
    if (!input || !reference) return;
    const replace =
      !config.value.includes("{{") &&
      input.selectionStart === input.selectionEnd;
    const start = replace ? 0 : input.selectionStart;
    const end = replace ? config.value.length : input.selectionEnd;
    update(
      "value",
      config.value.slice(0, start) + reference + config.value.slice(end),
    );
    const cursor = start + reference.length - 3;
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(cursor, cursor);
    });
  }
  return (
    <>
      <label>
        Value
        <textarea
          ref={field}
          rows={3}
          value={config.value}
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby="expression-help"
          placeholder="{{ $json.total }}"
          onChange={(event) => update("value", event.target.value)}
        />
      </label>
      <small
        className={styles.expressionHelp}
        id="expression-help"
        aria-live="polite"
      >
        {error || "Choose a field with dot notation, e.g. {{ $json.total }}."}
      </small>
      <label>
        Insert reference
        <select value="" onChange={(event) => insert(event.target.value)}>
          <option value="">Choose input or upstream node…</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
