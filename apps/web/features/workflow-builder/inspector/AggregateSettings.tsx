import {
  type AggregateOperation,
  aggregateItems,
  aggregateOperations,
  ItemError,
} from "@workflow/items";
import {
  aggregateOptions,
  checkJson,
  type MetricRule,
  maxMetrics,
  metricRules,
  ValidationError,
} from "@workflow/node-definitions";
import {
  Button,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
} from "@workflow/ui";
import { Plus, Trash2 } from "lucide-react";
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
import s from "./switch.module.css";

type Props = Pick<CollectionProps, "node" | "graph"> & {
  change: (config: Record<string, string>) => void;
};
function preview(props: Props, data: ReturnType<typeof previewSource>) {
  let options: string[] = [];
  try {
    const input = collectionInput(props, data);
    checkJson(input);
    options = collectionFields(input);
    const out = aggregateItems(input, aggregateOptions(props.node.data.config));
    checkJson(out);
    const sample = JSON.stringify(
      out.items.slice(0, 3).map((item) => item.json),
      null,
      2,
    );
    return {
      options,
      content: (
        <>
          <strong aria-live="polite">
            {input.count} in · {out.count} out
          </strong>
          {out.count ? (
            <pre>
              {sample.length > 2048 ? `${sample.slice(0, 2048)}…` : sample}
            </pre>
          ) : (
            <small>No groups in this input.</small>
          )}
          {out.count > 3 && <small>Showing the first 3 summaries.</small>}
        </>
      ),
    };
  } catch (error) {
    return {
      options,
      content: (
        <small role="status">
          {error instanceof ValidationError || error instanceof ItemError
            ? error.message
            : "Check the sample input or select a recorded run."}
        </small>
      ),
    };
  }
}
export function AggregateSettings(props: Props) {
  const { node, graph, change } = props;
  const id = useId();
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { options, content } = preview(props, data);
  const config = node.data.config;
  const metrics = metricRules(config.metrics);
  const save = (next: MetricRule[]) =>
    change({ ...config, metrics: JSON.stringify(next) });
  const update = (i: number, patch: Partial<MetricRule>) =>
    save(metrics.map((m, j) => (i === j ? { ...m, ...patch } : m)));
  function availableName(base: string) {
    let name = base;
    for (let i = 2; metrics.some((m) => m.name === name); i++)
      name = `${base}${i}`;
    return name;
  }
  return (
    <section className={s.rules} aria-label="Aggregate settings">
      <datalist id={id}>
        {options.map((field) => (
          <option key={field} value={field} />
        ))}
      </datalist>
      <Label htmlFor={`${id}-group`}>Group by (optional)</Label>
      <Input
        id={`${id}-group`}
        list={id}
        value={config.groupBy}
        maxLength={512}
        placeholder="All items"
        onChange={(e) => change({ ...config, groupBy: e.target.value })}
      />
      {metrics.map((metric, i) => (
        <div key={metric.id} className={s.rule}>
          <div className={s.heading}>
            <strong>Metric {i + 1}</strong>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove metric ${i + 1}`}
              disabled={metrics.length === 1}
              onClick={() => save(metrics.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
          <NativeSelect
            className="w-full"
            aria-label={`Operation ${i + 1}`}
            value={metric.operation}
            onChange={(e) => {
              const operation = e.target.value as AggregateOperation;
              update(i, {
                operation,
                name:
                  metric.name === metric.operation
                    ? availableName(operation)
                    : metric.name,
              });
            }}
          >
            {Object.entries(aggregateOperations).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {metric.operation !== "count" && (
            <>
              <Label htmlFor={`${id}-field-${i}`}>Numeric field</Label>
              <Input
                id={`${id}-field-${i}`}
                list={id}
                maxLength={512}
                placeholder="order.total"
                value={metric.field}
                onChange={(e) => update(i, { field: e.target.value })}
              />
            </>
          )}
          <Label htmlFor={`${id}-name-${i}`}>Output name</Label>
          <Input
            id={`${id}-name-${i}`}
            maxLength={64}
            value={metric.name}
            onChange={(e) => update(i, { name: e.target.value })}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={metrics.length >= maxMetrics}
        onClick={() =>
          save([
            ...metrics,
            {
              id: crypto.randomUUID(),
              operation: "sum",
              name: availableName("sum"),
              field: "",
            },
          ])
        }
      >
        <Plus />
        Add metric
      </Button>
      <section className={panel.panel} aria-label="Aggregate preview">
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        {content}
        <PreviewInput nodeId={node.id} data={data} />
      </section>
    </section>
  );
}
