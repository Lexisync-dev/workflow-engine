import { evaluateExpression } from "@workflow/expressions";
import {
  filterItems,
  type ItemCollection,
  ItemError,
  readCollection,
  splitOut,
} from "@workflow/items";
import {
  checkJson,
  compileFilter,
  type FilterRule,
  filterOperators,
  filterRules,
  maxFilterRules,
  object,
  ValidationError,
} from "@workflow/node-definitions";
import { Button, Input, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { PreviewInput, PreviewSourceSelect } from "./ExpressionPreview";
import { previewContext, previewSource } from "./expression-preview";
import panel from "./expression-preview.module.css";
import type { Draft, Tile } from "./graph";
import s from "./switch.module.css";
import { useBuilderStore } from "./useBuilderStore";

type Props = {
  node: Tile;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (rules: string) => void;
};

function collection(
  { node, graph }: Props,
  data: ReturnType<typeof previewSource>,
) {
  const context = previewContext(node.id, data.source, data.override);
  const input = context.json;
  // Only derive the direct manual → Split Out sample. A recorded input is
  // already the collection that reached Filter, even after graph edits.
  if (!data.snapshot && object(input)) {
    const parent = (id: string) =>
      graph.nodes.find(
        (n) => n.id === graph.edges.find((e) => e.target === id)?.source,
      );
    const split = parent(node.id);
    if (
      split?.data.kind === "splitOut" &&
      parent(split.id)?.data.kind === "manual"
    ) {
      const { value, valueMode } = split.data.config;
      return splitOut(
        valueMode === "expression"
          ? evaluateExpression(value, context)
          : Object.hasOwn(input, value)
            ? input[value]
            : undefined,
      );
    }
  }
  return readCollection(input);
}

function fields(input: ItemCollection) {
  const keys = new Set(["{{ $item }}", "{{ $index }}"]);
  function visit(value: unknown, prefix = "") {
    if (!object(value) || keys.size >= 50) return;
    for (const [key, child] of Object.entries(value)) {
      if (keys.size >= 50) break;
      if (
        !/^[a-zA-Z_$][\w$]*$/.test(key) ||
        ["constructor", "__proto__", "prototype"].includes(key)
      )
        continue;
      const path = prefix + key;
      if (object(child)) visit(child, `${path}.`);
      else if (!Array.isArray(child)) keys.add(path);
    }
  }
  for (const item of input.items.slice(0, 10)) visit(item.json);
  return [...keys];
}

function sample(items: ItemCollection["items"], label: string) {
  if (!items.length) return null;
  const text = JSON.stringify(items.slice(0, 3), null, 2);
  return (
    <details>
      <summary>{label} sample</summary>
      <pre>{text.length > 2048 ? `${text.slice(0, 2048)}…` : text}</pre>
      {items.length > 3 && <small>Showing the first 3 items.</small>}
    </details>
  );
}

function preview(props: Props, data: ReturnType<typeof previewSource>) {
  let options: string[] = [];
  try {
    const input = collection(props, data);
    checkJson(input);
    options = fields(input);
    const out = filterItems(input, compileFilter(props.node.data.config));
    const kept = new Set(out.items.map((item) => item.index));
    const excluded = input.items.filter((item) => !kept.has(item.index));
    return {
      options,
      content: (
        <>
          <strong aria-live="polite">
            {out.count} kept · {excluded.length} excluded
          </strong>
          {sample(out.items, "Kept")}
          {sample(excluded, "Excluded")}
        </>
      ),
    };
  } catch (error) {
    return {
      options,
      content: (
        <small role="status">
          {error instanceof ItemError || error instanceof ValidationError
            ? error.message
            : "Check the sample input or select a recorded run."}
        </small>
      ),
    };
  }
}

export function FilterRules(props: Props) {
  const { node, graph, change } = props;
  const id = useId();
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { options, content } = preview(props, data);
  const rules = filterRules(node.data.config.rules);
  const save = (next: FilterRule[]) => change(JSON.stringify(next));
  const update = (i: number, patch: Partial<FilterRule>) =>
    save(rules.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  return (
    <section className={s.rules} aria-label="Filter conditions">
      <datalist id={id}>
        {options.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>
      {rules.map((rule, i) => (
        <div className={s.rule} key={rule.id}>
          <div className={s.heading}>
            <strong>Condition {i + 1}</strong>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove condition ${i + 1}`}
              disabled={rules.length === 1}
              onClick={() => save(rules.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
          <Input
            aria-label={`Field ${i + 1}`}
            list={id}
            placeholder="order.total"
            value={rule.field}
            maxLength={512}
            onChange={(e) => update(i, { field: e.target.value })}
          />
          <NativeSelect
            aria-label={`Comparison ${i + 1}`}
            className="w-full"
            value={rule.operator}
            onChange={(e) =>
              update(i, { operator: e.target.value as FilterRule["operator"] })
            }
          >
            {Object.entries(filterOperators).map(([key, label]) => (
              <NativeSelectOption key={key} value={key}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            aria-label={`Value ${i + 1}`}
            placeholder="Value or item reference"
            maxLength={512}
            value={rule.value}
            onChange={(e) => update(i, { value: e.target.value })}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={rules.length >= maxFilterRules}
        onClick={() =>
          save([
            ...rules,
            {
              id: crypto.randomUUID(),
              field: "",
              operator: "equals",
              value: "",
            },
          ])
        }
      >
        <Plus />
        Add condition
      </Button>
      <section className={panel.panel} aria-label="Filter preview">
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        {content}
        <PreviewInput nodeId={node.id} data={data} />
      </section>
    </section>
  );
}
