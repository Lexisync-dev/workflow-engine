import {
  type AggregateOperation,
  type AggregateOptions,
  aggregateOperations,
  type Metric,
} from "@workflow/items";
import { itemField } from "../core/item-field";
import type { NodeDefinition } from "../core/node-definition";
import { checkJson, invalid, object, parse } from "../core/validation";

export type MetricRule = {
  id: string;
  operation: AggregateOperation;
  field: string;
  name: string;
};
export const maxMetrics = 8;
export const defaultMetric: MetricRule = {
  id: "first",
  operation: "count",
  field: "",
  name: "count",
};

export function metricRules(raw: unknown): MetricRule[] {
  if (typeof raw !== "string" || raw.length > 32000)
    invalid("Invalid Aggregate settings.");
  const list = parse(raw);
  if (!Array.isArray(list) || !list.length || list.length > maxMetrics)
    invalid(`Use 1–${maxMetrics} metrics.`);
  const ids = new Set<string>();
  return list.map((rule) => {
    if (
      !object(rule) ||
      Object.keys(rule).length !== 4 ||
      typeof rule.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(rule.id) ||
      ids.has(rule.id) ||
      typeof rule.operation !== "string" ||
      !Object.hasOwn(aggregateOperations, rule.operation) ||
      typeof rule.field !== "string" ||
      rule.field.length > 512 ||
      typeof rule.name !== "string" ||
      rule.name.length > 64
    )
      invalid("Invalid metric or duplicate ID.");
    ids.add(rule.id);
    checkJson(rule);
    return {
      id: rule.id,
      operation: rule.operation as AggregateOperation,
      field: rule.field,
      name: rule.name,
    };
  });
}

export function aggregateOptions({
  groupBy,
  metrics,
}: Record<string, unknown>): AggregateOptions {
  if (typeof groupBy !== "string" || groupBy.length > 512)
    invalid("Enter a group field or leave it blank.");
  const names = new Set(["group", "__proto__", "constructor", "prototype"]);
  const compiled = metricRules(metrics).map(
    ({ name, field, operation }): Metric => {
      if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/.test(name) || names.has(name))
        invalid(
          "Use a unique output name starting with a letter or underscore. The group field is reserved.",
        );
      names.add(name);
      if (operation === "count") return { name, operation };
      return { name, operation, select: itemField(field) };
    },
  );
  return {
    groupBy: groupBy.trim() ? itemField(groupBy) : undefined,
    metrics: compiled,
  };
}

export const aggregateDefinition = {
  type: "aggregate",
  category: "transformations",
  name: "Aggregate",
  version: 1,
  color: "#a45329",
  defaults: { groupBy: "", metrics: JSON.stringify([defaultMetric]) },
  properties: [
    { key: "groupBy", label: "Group by (optional)" },
    { key: "metrics", collection: "metrics", label: "Metrics" },
  ],
  ports: ["out"],
  hint: "Leave Group by blank for one summary. Count includes every item. Numeric metrics skip null and missing values. Use {{ $item }} for primitive values.",
  validate(config) {
    aggregateOptions(config);
  },
} satisfies NodeDefinition;
