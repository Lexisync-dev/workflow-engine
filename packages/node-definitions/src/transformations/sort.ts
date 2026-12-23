import { type SortKey, sortTypes } from "@workflow/items";
import { itemField } from "../core/item-field";
import type { NodeDefinition } from "../core/node-definition";
import { checkJson, invalid, object, parse } from "../core/validation";

export type SortRule = Omit<SortKey, "select"> & { id: string; field: string };
export const maxSortRules = 8;
export const defaultSortRule: SortRule = {
  id: "first",
  field: "total",
  type: "number",
  direction: "desc",
  nulls: "last",
};

export function sortRules(raw: unknown): SortRule[] {
  if (typeof raw !== "string" || raw.length > 32000)
    invalid("Invalid Sort settings.");
  const rules = parse(raw);
  if (!Array.isArray(rules) || !rules.length || rules.length > maxSortRules)
    invalid(`Use 1–${maxSortRules} sort fields.`);
  const ids = new Set<string>();
  return rules.map((rule) => {
    if (
      !object(rule) ||
      Object.keys(rule).length !== 5 ||
      typeof rule.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(rule.id) ||
      ids.has(rule.id) ||
      typeof rule.field !== "string" ||
      rule.field.length > 512 ||
      typeof rule.type !== "string" ||
      !Object.hasOwn(sortTypes, rule.type) ||
      (rule.direction !== "asc" && rule.direction !== "desc") ||
      (rule.nulls !== "first" && rule.nulls !== "last")
    )
      invalid("Invalid Sort field or duplicate ID.");
    checkJson(rule);
    ids.add(rule.id);
    return {
      id: rule.id,
      field: rule.field,
      type: rule.type as SortRule["type"],
      direction: rule.direction,
      nulls: rule.nulls,
    };
  });
}

export function compileSort(config: Record<string, unknown>): SortKey[] {
  return sortRules(config.rules).map(({ field, type, direction, nulls }) => ({
    type,
    direction,
    nulls,
    select: itemField(field),
  }));
}

export const sortDefinition = {
  type: "sort",
  category: "transformations",
  name: "Sort",
  version: 1,
  color: "#4668ae",
  ports: ["out"],
  defaults: { rules: JSON.stringify([defaultSortRule]) },
  properties: [{ key: "rules", collection: "sort", label: "Sort fields" }],
  hint: "Fields apply from top to bottom. Use order.total, {{ $item }} or {{ $index }}. Nulls include missing fields. Dates require YYYY-MM-DD or a timestamp with a time zone.",
  validate(config) {
    compileSort(config);
  },
} satisfies NodeDefinition;
