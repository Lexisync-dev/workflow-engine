import { evaluateExpression, validateExpression } from "@workflow/expressions";
import {
  comparisons,
  matchSwitch,
  maxSwitchRules,
  object,
  type SwitchRule,
  switchRules,
} from "@workflow/node-definitions";
import { Button, Input, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { referenceOptions } from "../expressions/expression-editor";
import {
  previewContext,
  previewSource,
} from "../expressions/expression-preview";
import previewStyle from "../expressions/expression-preview.module.css";
import type { Draft, Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import s from "./switch.module.css";

interface Props {
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (rules: string) => void;
}

function preview(
  node: Tile,
  graph: Props["graph"],
  data: ReturnType<typeof previewSource>,
) {
  try {
    const { config } = node.data;
    const context = previewContext(node.id, data.source, data.override);
    const { value } = config;
    if (config.valueMode === "expression") {
      validateExpression(value, referenceOptions(node.id, graph).ancestors);
      return matchSwitch(config, evaluateExpression(value, context));
    }
    const input = context.json;
    return matchSwitch(
      config,
      object(input) && Object.hasOwn(input, value) ? input[value] : undefined,
    );
  } catch {
    return [];
  }
}

export function SwitchRules({ node, graph, change }: Props) {
  const state = useBuilderStore((s) => s.preview);
  const source = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const matches = preview(node, graph, source);
  const rules = switchRules(node.data.config.rules);
  function save(next: SwitchRule[]) {
    change(JSON.stringify(next));
  }
  function modify(index: number, patch: Partial<SwitchRule>) {
    save(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  }
  function move(from: number, to: number) {
    const next = [...rules];
    next.splice(to, 0, ...next.splice(from, 1));
    save(next);
  }
  function remove(id: string) {
    const count = graph.edges.filter(
      (e) => e.source === node.id && e.sourceHandle === id,
    ).length;
    if (
      count &&
      !window.confirm(
        `Remove this rule and disconnect ${count} outgoing ${count === 1 ? "connection" : "connections"}?`,
      )
    )
      return;
    save(rules.filter((rule) => rule.id !== id));
  }
  function add() {
    let number = rules.length + 1;
    while (
      rules.some((rule) => rule.label.trim().toLowerCase() === `rule ${number}`)
    )
      number++;
    save([
      ...rules,
      {
        id: `case_${crypto.randomUUID()}`,
        label: `Rule ${number}`,
        color: "#6371cb",
        operator: "equals",
        value: "",
      },
    ]);
  }
  return (
    <section className={s.rules} aria-label="Routing rules">
      <div className={s.heading}>
        <strong>Rules</strong>
        <span>
          {rules.length} / {maxSwitchRules}
        </span>
      </div>
      {node.data.config.valueMode !== "expression" && (
        <div className={previewStyle.panel}>
          <strong>Preview input</strong>
          <PreviewSourceSelect />
          <PreviewInput nodeId={node.id} data={source} />
        </div>
      )}
      <small aria-live="polite">
        {source.snapshot && source.override === undefined
          ? source.snapshot.label
          : "Sample input"}{" "}
        →{" "}
        {matches.length
          ? matches
              .map(
                (id) =>
                  rules.find((rule) => rule.id === id)?.label ?? "Fallback",
              )
              .join(", ")
          : "Preview unavailable"}
      </small>
      {rules.map((rule, i) => (
        <fieldset
          key={rule.id}
          className={s.rule}
          data-match={matches.includes(rule.id)}
        >
          <legend className="sr-only">Rule {i + 1}</legend>
          <div className={s.heading}>
            <input
              type="color"
              aria-label={`Rule ${i + 1} color`}
              value={rule.color}
              onChange={(e) => modify(i, { color: e.target.value })}
            />
            <Input
              aria-label={`Rule ${i + 1} name`}
              maxLength={32}
              value={rule.label}
              placeholder="Output name"
              onChange={(e) => modify(i, { label: e.target.value })}
            />
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={!i}
              aria-label={`Move rule ${i + 1} up`}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={i === rules.length - 1}
              aria-label={`Move rule ${i + 1} down`}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              disabled={rules.length === 1}
              aria-label={`Remove rule ${i + 1}`}
              onClick={() => remove(rule.id)}
            >
              <Trash2 />
            </Button>
          </div>
          <NativeSelect
            className="w-full"
            aria-label={`Rule ${i + 1} comparison`}
            value={rule.operator}
            onChange={(e) =>
              modify(i, { operator: e.target.value as SwitchRule["operator"] })
            }
          >
            {Object.entries(comparisons).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            aria-label={`Rule ${i + 1} value`}
            value={rule.value}
            maxLength={512}
            placeholder="Comparison value"
            onChange={(e) => modify(i, { value: e.target.value })}
          />
        </fieldset>
      ))}
      <Button
        variant="outline"
        size="sm"
        disabled={rules.length >= maxSwitchRules}
        onClick={add}
      >
        <Plus /> Add rule
      </Button>
      <div className={s.heading}>
        <strong>Fallback</strong>
        <span>No rules match</span>
      </div>
    </section>
  );
}
