export interface NodeProperty {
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
export const value = { key: "value", label: "Value" };
