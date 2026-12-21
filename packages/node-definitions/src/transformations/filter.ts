import {
  acceptsOperand,
  compare,
  filterOperators,
  type Operator,
} from "@workflow/conditions";
import { compileItemReference, ExpressionError } from "@workflow/expressions";
import type { Json } from "@workflow/types";
import type { NodeDefinition } from "../core/node-definition";
import { checkJson, invalid, object, parse } from "../core/validation";

export { filterOperators };
export type FilterRule = {
  id: string;
  field: string;
  operator: Operator;
  value: string;
};
export const maxFilterRules = 8;
export const defaultFilterRule: FilterRule = {
  id: "first",
  field: "total",
  operator: "gt",
  value: "100",
};

export function filterRules(raw: unknown): FilterRule[] {
  if (typeof raw !== "string" || raw.length > 64000)
    invalid("Invalid Filter rules.");
  const rules = parse(raw);
  if (!Array.isArray(rules) || !rules.length || rules.length > maxFilterRules)
    invalid(`Use 1–${maxFilterRules} filter conditions.`);
  const ids = new Set<string>();
  return rules.map((rule) => {
    if (
      !object(rule) ||
      Object.keys(rule).length !== 4 ||
      typeof rule.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(rule.id) ||
      ids.has(rule.id) ||
      typeof rule.field !== "string" ||
      rule.field.length > 512 ||
      typeof rule.operator !== "string" ||
      !Object.hasOwn(filterOperators, rule.operator) ||
      typeof rule.value !== "string" ||
      rule.value.length > 512
    )
      invalid("Invalid Filter condition.");
    checkJson(rule);
    ids.add(rule.id);
    return {
      id: rule.id,
      field: rule.field,
      operator: rule.operator as Operator,
      value: rule.value,
    };
  });
}

function reference(source: string) {
  try {
    return compileItemReference(source);
  } catch (error) {
    if (error instanceof ExpressionError)
      invalid("Enter an item field, {{ $item }} path or {{ $index }}.");
    throw error;
  }
}

type Item = { json: Json; index: number };
export function compileFilter(config: Record<string, unknown>) {
  const { mode } = config;
  if (mode !== "all" && mode !== "any") invalid("Choose All or Any.");
  const tests = filterRules(config.rules).map(({ field, operator, value }) => {
    const path = field.trim();
    if (!path) invalid("Enter a field to filter.");
    const left = reference(
      path.startsWith("{{")
        ? path
        : `{{ $item${path.startsWith("[") ? "" : "."}${path} }}`,
    );
    const right = value.trim().startsWith("{{") ? reference(value) : undefined;
    const fixed = parse(value);
    if (!right) {
      checkJson(fixed);
      if (!acceptsOperand(operator, fixed))
        invalid(
          "Choose a compatible value. Use numbers for ranges, text for string comparisons and ISO dates for date comparisons.",
        );
    }
    return ({ json, index }: Item) =>
      compare(left(json, index), operator, right ? right(json, index) : fixed);
  });
  return (item: Item) =>
    mode === "all"
      ? tests.every((test) => test(item))
      : tests.some((test) => test(item));
}

export const filterDefinition = {
  type: "filter",
  category: "transformations",
  version: 1,
  name: "Filter",
  color: "#28775d",
  ports: ["out"],
  defaults: { mode: "all", rules: JSON.stringify([defaultFilterRule]) },
  properties: [
    {
      key: "mode",
      label: "Keep items matching",
      options: { all: "All conditions (AND)", any: "Any condition (OR)" },
    },
    { key: "rules", label: "Conditions" },
  ],
  hint: "Use nested fields like order.total or references like {{ $item.total }} and {{ $index }}. Quote numeric text. Dates use YYYY-MM-DD or ISO timestamps with a time zone.",
  validate(config) {
    compileFilter(config);
  },
} satisfies NodeDefinition;
