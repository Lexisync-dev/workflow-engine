"use server";
import type {
  ApiError,
  PlaygroundGraph,
  PlaygroundResult,
} from "@workflow/contracts";
import { headers } from "next/headers";
import { authorization } from "../../lib/api/authorization";

export async function testWorkflow(
  graph: PlaygroundGraph,
): Promise<PlaygroundResult | ApiError> {
  const token = authorization((await headers()).get("authorization"));
  try {
    const response = await fetch(
      new URL(
        "/playground/execute",
        process.env.API_URL ?? "http://127.0.0.1:3001",
      ),
      {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: token } : {}),
        },
        body: JSON.stringify(graph),
      },
    );
    if (response.ok) return await response.json();
    if ([400, 401, 403, 413].includes(response.status)) {
      const { message } = await response.json();
      if (message) return { error: String(message) };
    }
  } catch {
    /* Display a stable error for connectivity and timeout failures. */
  }
  return {
    error:
      "Unable to test this workflow. Check the API connection and try again.",
  };
}
