import type { NodeContext } from "@workflow/engine";
import {
  checkJson,
  hasRequestBody,
  validateNode,
} from "@workflow/node-definitions";
import type { HttpTarget, Json } from "@workflow/types";
import { resolveValue } from "../../input";
import { approvedTarget } from "./policy";

export interface HttpAccess {
  targets: HttpTarget[];
  authorize: (
    target: HttpTarget,
    send: (secret?: string) => Promise<void>,
  ) => Promise<void>;
}

const maxBytes = 65536;
function rejectRequest(): never {
  throw new Error("HTTP request failed.");
}

async function readJson(response: Response, secret?: string): Promise<Json> {
  if (response.status === 204) return null;
  if (
    !response.body ||
    !/^application\/(?:[\w.+-]+\+)?json(?:\s*;|$)/i.test(
      response.headers.get("content-type") ?? "",
    )
  )
    rejectRequest();
  const reader = response.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) rejectRequest();
      bytes.set(value, size);
      size += value.length;
    }
  } finally {
    await reader.cancel();
  }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    bytes.subarray(0, size),
  );
  const result: Json = JSON.parse(text);
  checkJson(result);
  // Reject the whole response if a provider reflects authentication, even escaped in JSON.
  function inspect(value: Json) {
    if (typeof value === "string" && secret && value.includes(secret))
      rejectRequest();
    if (value && typeof value === "object")
      for (const [key, item] of Object.entries(value)) {
        if (
          /^(?:authorization|proxy-authorization|x-api-key|cookie|set-cookie|password|secret|(?:access|refresh|id)[_-]?token|token|api[_-]?key)$/i.test(
            key,
          )
        )
          rejectRequest();
        inspect(key);
        inspect(item);
      }
  }
  inspect(result);
  if (secret && text.includes(secret)) rejectRequest();
  return result;
}

export async function execute(ctx: NodeContext, access?: HttpAccess) {
  if (!access || ctx.attempt !== 1) rejectRequest();
  const target = approvedTarget(access.targets, ctx.config);
  if (!target) rejectRequest();
  validateNode(
    {
      id: ctx.nodeKey,
      kind: "httpRequest",
      config: ctx.config as Record<string, string>,
    },
    false,
  );
  const deadline = AbortSignal.timeout(10000);
  const signal = ctx.signal
    ? AbortSignal.any([deadline, ctx.signal])
    : deadline;
  const { method, url, kind } = target;
  let body: string | undefined;
  if (hasRequestBody(method)) {
    const value = resolveValue(ctx);
    checkJson(value);
    body = JSON.stringify(value);
    if (new TextEncoder().encode(body).length > maxBytes) rejectRequest();
  }
  const out: Record<string, Json> = {};
  try {
    await access.authorize(target, async (secret) => {
      signal.throwIfAborted();
      const headers = new Headers({ Accept: "application/json" });
      if (body !== undefined) headers.set("Content-Type", "application/json");
      if (kind && !secret) rejectRequest();
      if (secret && kind === "bearer")
        headers.set("Authorization", `Bearer ${secret}`);
      if (secret && kind === "apiKey") headers.set("X-API-Key", secret);
      const response = await fetch(url, {
        method,
        headers,
        body,
        signal,
        redirect: "manual",
        credentials: "omit",
        keepalive: false,
      });
      try {
        if (!response.ok) rejectRequest();
        out.status = response.status;
        if (target.response === "json")
          out.body = await readJson(response, secret);
      } finally {
        if (!response.body?.locked) await response.body?.cancel();
      }
    });
    if (!out.status) rejectRequest();
    return { out };
  } catch {
    return rejectRequest();
  }
}
