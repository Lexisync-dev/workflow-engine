export interface NodeProperty {
  key: string;
  label: string;
  multiline?: boolean;
  options?: Record<string, string>;
}
export const field = { key: "field", label: "Field" };
export const value = { key: "value", label: "Value" };
