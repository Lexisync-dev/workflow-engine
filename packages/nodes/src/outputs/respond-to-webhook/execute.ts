import type { NodeExecutor } from "@workflow/engine";
import {
  responseBody,
  responseHeaders,
  responseStatus,
} from "@workflow/node-definitions";
import { resolveValue } from "../../input";

// Only a live authenticated ingress can send this committed result to a caller.
export const execute: NodeExecutor = (ctx) => ({
  out: {
    status: responseStatus(ctx.config.status),
    headers: responseHeaders(JSON.parse(String(ctx.config.headers))),
    body: responseBody(
      ctx.config.valueMode === "expression"
        ? resolveValue(ctx)
        : JSON.parse(String(ctx.config.value)),
    ),
  },
});
