import type { ApiError, RerunRequest } from "@workflow/contracts";
import {
  ValidationError,
  validateTriggerInput,
} from "@workflow/node-definitions";

// Omission reuses the effective input, including any override on a previous rerun.
// An explicitly entered {} replaces that input with an empty object.
export function rerunRequest(text?: string): RerunRequest | ApiError {
  if (text === undefined) return {};
  try {
    if (typeof text !== "string") return { error: "Enter a JSON object." };
    return { input: validateTriggerInput(JSON.parse(text)) };
  } catch (error) {
    return {
      error:
        error instanceof ValidationError
          ? error.message
          : 'Enter valid JSON, for example { "total": 90 }.',
    };
  }
}
