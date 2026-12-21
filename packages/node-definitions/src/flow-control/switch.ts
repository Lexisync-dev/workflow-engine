import type { OutputPort } from "@workflow/types";
import type { NodeDefinition } from "../core/node-definition";
import {
  checkJson,
  invalid,
  isExpression,
  object,
  parse,
} from "../core/validation";

export const comparisons = {
  equals: "Equals",
  notEquals: "Does not equal",
  contains: "Contains",
  startsWith: "Starts with",
  gt: "Greater than",
  gte: "At least",
  lt: "Less than",
  lte: "At most",
};
export type SwitchRule = Required<OutputPort> & {
  operator: keyof typeof comparisons;
  value: string;
};
export const maxSwitchRules = 8;
const defaults: SwitchRule[] = [
  {
    id: "case_paid",
    label: "Paid",
    color: "#16825f",
    operator: "equals",
    value: "paid",
  },
  {
    id: "case_pending",
    label: "Pending",
    color: "#bf7415",
    operator: "equals",
    value: "pending",
  },
];
const fallback = { id: "fallback", label: "Fallback", color: "#778294" };

export function switchRules(raw: unknown): SwitchRule[] {
  if (typeof raw !== "string" || raw.length > 32000)
    invalid("Invalid switch rules.");
  const list = parse(raw);
  if (!Array.isArray(list) || !list.length || list.length > maxSwitchRules)
    invalid(`Use 1–${maxSwitchRules} rules.`);
  const ids = new Set<string>();
  return list.map((rule) => {
    if (
      !object(rule) ||
      Object.keys(rule).length !== 5 ||
      typeof rule.id !== "string" ||
      !/^case_[a-zA-Z0-9_-]{1,48}$/.test(rule.id) ||
      ids.has(rule.id) ||
      typeof rule.label !== "string" ||
      rule.label.length > 32 ||
      typeof rule.color !== "string" ||
      !/^#[0-9a-f]{6}$/i.test(rule.color) ||
      typeof rule.operator !== "string" ||
      !Object.hasOwn(comparisons, rule.operator) ||
      typeof rule.value !== "string" ||
      rule.value.length > 512
    )
      invalid("Invalid Switch rule or duplicate output ID.");
    checkJson(rule);
    ids.add(rule.id);
    return {
      id: rule.id,
      label: rule.label,
      color: rule.color,
      operator: rule.operator as SwitchRule["operator"],
      value: rule.value,
    };
  });
}

function expected(rule: SwitchRule) {
  const value = parse(rule.value);
  if (value !== null && typeof value === "object")
    invalid("Compare against a string, boolean, number or null.");
  checkJson(value);
  if (
    ["gt", "gte", "lt", "lte"].includes(rule.operator) &&
    typeof value !== "number"
  )
    invalid("Use a number for a range comparison.");
  if (
    ["contains", "startsWith"].includes(rule.operator) &&
    typeof value !== "string"
  )
    invalid("Use text for a string comparison.");
  return value;
}
function matches(actual: unknown, rule: SwitchRule) {
  const value = expected(rule);
  if (actual === undefined || (actual !== null && typeof actual === "object"))
    return false;
  switch (rule.operator) {
    case "equals":
      return actual === value;
    case "notEquals":
      return actual !== value;
    case "contains":
      return typeof actual === "string" && actual.includes(String(value));
    case "startsWith":
      return typeof actual === "string" && actual.startsWith(String(value));
    default:
      if (typeof actual !== "number" || typeof value !== "number") return false;
      switch (rule.operator) {
        case "gt":
          return actual > value;
        case "gte":
          return actual >= value;
        case "lt":
          return actual < value;
        case "lte":
          return actual <= value;
      }
  }
}

// Shared by the browser preview and the server executor. Every match forwards the same item.
export function matchSwitch(config: Record<string, unknown>, actual: unknown) {
  const selected: string[] = [];
  for (const rule of switchRules(config.rules)) {
    if (!matches(actual, rule)) continue;
    selected.push(rule.id);
    if (config.mode === "first") break;
  }
  return selected.length ? selected : [fallback.id];
}

export const switchDefinition: NodeDefinition & { type: "switch" } = {
  type: "switch",
  category: "flow-control",
  name: "Switch",
  color: "#5261c4",
  version: 1,
  defaults: {
    valueMode: "fixed",
    value: "status",
    mode: "first",
    rules: JSON.stringify(defaults),
  },
  properties: [
    {
      key: "valueMode",
      label: "Compare",
      options: { fixed: "Field name", expression: "Expression" },
    },
    { key: "value", label: "Field or expression" },
    {
      key: "mode",
      label: "Routing",
      options: { first: "First match", all: "All matches" },
    },
    { key: "rules", label: "Rules" },
  ],
  ports: [...defaults.map((rule) => rule.id), fallback.id],
  resolvePorts(config) {
    return [
      ...switchRules(config.rules).map(({ id, label, color }, index) => ({
        id,
        label: label.trim() || `Rule ${index + 1}`,
        color,
      })),
      fallback,
    ];
  },
  hint: "Rules run from top to bottom. Use JSON for numbers, booleans and null. Quote numeric text. Fallback receives unmatched items.",
  validate(config) {
    if (!["first", "all"].includes(config.mode))
      invalid("Choose a routing mode.");
    if (
      !isExpression(config) &&
      (!config.value.trim() || config.value.length > 80)
    )
      invalid("Enter a top-level field name.");
    const labels = new Set(["fallback"]);
    for (const rule of switchRules(config.rules)) {
      const name = rule.label.trim().toLowerCase();
      if (!name || labels.has(name))
        invalid("Give each output a unique name. Fallback is reserved.");
      labels.add(name);
      expected(rule);
    }
  },
};
