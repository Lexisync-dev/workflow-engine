export interface NodeProperty {
  control?: "integer" | "webhookCredential";
  expressionMode?: string;
  collection?:
    | "steps"
    | "metrics"
    | "duplicates"
    | "sort"
    | "filter"
    | "switch";
  when?: { key: string; values: string[] };
  key: string;
  label: string;
  multiline?: boolean;
  options?: Record<string, string>;
}
export const field = { key: "field", label: "Field" };
export const valueMode = {
  key: "valueMode",
  label: "Value mode",
  options: { fixed: "Fixed", expression: "Expression" },
};
export const value = {
  key: "value",
  expressionMode: "valueMode",
  label: "Value",
};
