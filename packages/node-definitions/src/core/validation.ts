import { ExpressionError, validateExpression } from "@workflow/expressions";
import type { Json } from "@workflow/types";
export class ValidationError extends Error {}
export function invalid(message: string): never {
  throw new ValidationError(message);
}
export function object(value: unknown): value is Record<string, Json> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function parse(text: string): Json {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
export function checkJson(value: Json, depth = 0) {
  if (depth > 12) invalid("Use JSON nested at most 12 levels deep.");
  if (
    typeof value === "string" &&
    (value.includes("\0") || /[\uD800-\uDFFF]/u.test(value))
  )
    invalid("Invalid character in JSON.");
  if (typeof value === "number" && !Number.isFinite(value))
    invalid("Enter a finite number.");
  if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value)) {
      checkJson(key, depth + 1);
      checkJson(item, depth + 1);
    }
}

export function validateTriggerInput(input: unknown) {
  if (!object(input)) invalid("Manual trigger input must be a JSON object.");
  checkJson(input);
  return input;
}

export function validateField(config: Record<string, string>) {
  if (!config.field.trim() || config.field.length > 80)
    invalid("Enter a field name of up to 80 characters.");
}

export function isExpression(
  config: Record<string, string>,
  ancestors?: readonly string[],
) {
  if (config.valueMode === undefined || config.valueMode === "fixed")
    return false;
  if (config.valueMode !== "expression") invalid("Choose Fixed or Expression.");
  try {
    validateExpression(config.value, ancestors);
  } catch (error) {
    if (error instanceof ExpressionError) invalid(error.message);
    throw error;
  }
  return true;
}

export function validCredentialId(value: unknown) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}
