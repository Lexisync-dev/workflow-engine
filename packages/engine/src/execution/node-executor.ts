import type {
  NodeContext,
  NodeExecutor,
  Outputs,
} from "../interfaces/node-context";

// Enforce JSONB-compatible values and isolate downstream handlers from mutation.

function snapshot(result: Outputs): Outputs {
  if (!result || Array.isArray(result) || typeof result !== "object")
    throw new TypeError();
  return JSON.parse(
    JSON.stringify(result, (key, value) => {
      for (const item of [key, value]) {
        if (
          typeof item === "string" &&
          (item.includes("\0") || /[\uD800-\uDFFF]/u.test(item))
        )
          throw new TypeError();
      }
      if (
        value === undefined ||
        (typeof value === "number" && !Number.isFinite(value))
      )
        throw new TypeError();
      return value;
    }),
  );
}

export async function invokeNode(
  execute: NodeExecutor,
  context: NodeContext,
  getNodeOutput: NodeContext["getNodeOutput"],
) {
  try {
    return snapshot(
      await execute({ ...structuredClone(context), getNodeOutput }),
    );
  } catch {
    // Handler exceptions can include secrets. Never persist their contents.
    return undefined;
  }
}
