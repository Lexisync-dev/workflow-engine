import {
  type ExpressionContext,
  ExpressionError,
  evaluateExpression,
  validateExpression,
} from "@workflow/expressions";
import {
  object,
  ValidationError,
  validateTriggerInput,
} from "@workflow/node-definitions";

type Json = ExpressionContext["json"];
type Outputs = Record<string, Json>;
export type PreviewData = {
  source: string | PreviewSnapshot;
  override?: string;
};
export type PreviewSnapshot = {
  label: string;
  executionId?: string;
  namedInputs?: Map<string, { port: string; value: Json }[]>;
  inputs: Map<string, Json>;
  outputs: Map<string, Json>;
  ports?: Map<string, Outputs>;
};
export function previewContext(
  nodeId: string,
  source: string | PreviewSnapshot,
  sampleOverride?: string,
): ExpressionContext {
  const sample = typeof source === "string";
  const json = sample ? source : sampleOverride;
  const input =
    json === undefined && !sample
      ? source.inputs.get(nodeId)
      : validateTriggerInput(JSON.parse(json ?? "{}"));
  return {
    get json() {
      if (!object(input))
        throw new ExpressionError(
          "No recorded input for this node. It may have been skipped. Try sample input.",
        );
      return input;
    },
    execution: {
      get id() {
        if (sample) return "sample";
        if (!source.executionId)
          throw new ExpressionError(
            "This test did not record an execution ID.",
          );
        return source.executionId;
      },
    },
    node(id) {
      if (sample)
        throw new ExpressionError(
          "Use Test or select a run in History to preview node outputs.",
        );
      if (!source.outputs.has(id))
        throw new ExpressionError(
          "No single output was recorded for this upstream node. Check for a skipped branch.",
        );
      return source.outputs.get(id);
    },
  };
}

export function previewExpression(
  value: string,
  nodeId: string,
  ancestors: string[],
  source: string | PreviewSnapshot,
  sampleOverride?: string,
) {
  try {
    validateExpression(value, ancestors);
    const result = evaluateExpression(
      value,
      previewContext(nodeId, source, sampleOverride),
    );
    const text = JSON.stringify(result, null, 2);
    return {
      type:
        result === null
          ? "null"
          : Array.isArray(result)
            ? "array"
            : typeof result,
      text: text.length > 4096 ? `${text.slice(0, 4096)}…` : text,
      truncated: text.length > 4096,
    };
  } catch (error) {
    if (error instanceof SyntaxError)
      return { error: "Enter valid JSON for the sample input." };
    if (error instanceof ValidationError)
      return { error: "Use a valid JSON object, up to 12 levels deep." };
    if (error instanceof ExpressionError) return { error: error.message };
    return { error: "Could not preview this value." };
  }
}
