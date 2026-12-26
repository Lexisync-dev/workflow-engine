import {
  ItemError,
  sortItems,
  sortTypes,
  type WorkflowItem,
} from "@workflow/items";
import {
  checkJson,
  compileSort,
  defaultSortRule,
  maxSortRules,
  type SortRule,
  sortRules,
  ValidationError,
} from "@workflow/node-definitions";
import { Button, Input, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { previewSource } from "../expressions/expression-preview";
import panel from "../expressions/expression-preview.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";
import {
  type CollectionProps,
  collectionFields,
  collectionInput,
} from "./collection-preview";
import styles from "./sort.module.css";
import s from "./switch.module.css";

function preview(
  props: CollectionProps,
  data: ReturnType<typeof previewSource>,
) {
  let options: string[] = [];
  try {
    const input = collectionInput(props, data);
    checkJson(input);
    options = collectionFields(input);
    const keys = compileSort(props.node.data.config);
    const result = sortItems(input, keys);
    const cell = (item: WorkflowItem) => {
      const text = keys
        .map((key) => {
          const value = key.select(item.json, item.index);
          return value === undefined ? "missing" : JSON.stringify(value);
        })
        .join(" · ");
      return (
        <td>
          <span>#{item.index}</span> {text.slice(0, 120)}
          {text.length > 120 ? "…" : ""}
        </td>
      );
    };
    return {
      options,
      content: (
        <>
          <strong aria-live="polite">
            {result.count} {result.count === 1 ? "item" : "items"}
          </strong>
          {result.count > 0 ? (
            <>
              <table className={styles.order} aria-label="Sort preview">
                <thead>
                  <tr>
                    <th>Before</th>
                    <th>After</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.slice(0, 6).map((item, i) => (
                    <tr key={item.index}>
                      {cell(input.items[i])}
                      {cell(item)}
                    </tr>
                  ))}
                </tbody>
              </table>
              <small>
                {result.count > 6 ? "First 6 rows. " : ""}# shows the original
                index. Values follow field priority.
              </small>
            </>
          ) : (
            <small>The next node receives an empty collection.</small>
          )}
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

export function SortRules(props: CollectionProps) {
  const { node, graph, change } = props;
  const id = useId();
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { options, content } = preview(props, data);
  const rules = sortRules(node.data.config.rules);
  const save = (next: SortRule[]) => change(JSON.stringify(next));
  const update = (i: number, patch: Partial<SortRule>) =>
    save(rules.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  function move(i: number, to: number) {
    const next = [...rules];
    next.splice(to, 0, ...next.splice(i, 1));
    save(next);
  }
  return (
    <section className={s.rules} aria-label="Sort fields">
      <datalist id={id}>
        {options.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>
      {rules.map((rule, i) => (
        <div className={s.rule} key={rule.id}>
          <div className={s.heading}>
            <strong className={styles.priority}>
              {i === 0 ? "Sort by" : "Then by"}
            </strong>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={!i}
              aria-label={`Move field ${i + 1} up`}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={i === rules.length - 1}
              aria-label={`Move field ${i + 1} down`}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={rules.length === 1}
              aria-label={`Remove field ${i + 1}`}
              onClick={() => save(rules.filter((_, j) => i !== j))}
            >
              <Trash2 />
            </Button>
          </div>
          <Input
            list={id}
            aria-label={`Sort field ${i + 1}`}
            value={rule.field}
            placeholder="order.total"
            maxLength={512}
            onChange={(e) => update(i, { field: e.target.value })}
          />
          <NativeSelect
            aria-label={`Data type ${i + 1}`}
            className="w-full"
            value={rule.type}
            onChange={(e) =>
              update(i, { type: e.target.value as SortRule["type"] })
            }
          >
            {Object.entries(sortTypes).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={`Direction ${i + 1}`}
            className="w-full"
            value={rule.direction}
            onChange={(e) =>
              update(i, { direction: e.target.value as SortRule["direction"] })
            }
          >
            <NativeSelectOption value="asc">Ascending</NativeSelectOption>
            <NativeSelectOption value="desc">Descending</NativeSelectOption>
          </NativeSelect>
          <NativeSelect
            aria-label={`Null placement ${i + 1}`}
            className="w-full"
            value={rule.nulls}
            onChange={(e) =>
              update(i, { nulls: e.target.value as SortRule["nulls"] })
            }
          >
            <NativeSelectOption value="first">Nulls first</NativeSelectOption>
            <NativeSelectOption value="last">Nulls last</NativeSelectOption>
          </NativeSelect>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={rules.length >= maxSortRules}
        onClick={() =>
          save([
            ...rules,
            {
              ...defaultSortRule,
              id: crypto.randomUUID(),
              field: "",
              type: "string",
              direction: "asc",
            },
          ])
        }
      >
        <Plus />
        Add sort field
      </Button>
      <section className={panel.panel} aria-label="Sort live preview">
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        {content}
        <PreviewInput nodeId={node.id} data={data} />
      </section>
    </section>
  );
}
