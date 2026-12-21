import { compileItemReference, ExpressionError } from "@workflow/expressions";
import { invalid } from "./validation";
export function reference(source: string) {
  try {
    return compileItemReference(source);
  } catch (error) {
    if (error instanceof ExpressionError)
      invalid("Enter an item field, {{ $item }} path or {{ $index }}.");
    throw error;
  }
}

export function itemField(field: string) {
  const path = field.trim();
  if (!path) invalid("Enter an item field.");
  return reference(
    path.startsWith("{{")
      ? path
      : `{{ $item${path.startsWith("[") ? "" : "."}${path} }}`,
  );
}
