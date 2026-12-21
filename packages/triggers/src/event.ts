import { checkJson, object } from "@workflow/node-definitions";
import type { JsonObject } from "@workflow/types";

export class TriggerError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export class WebhookError extends TriggerError {}
export interface Delivery {
  method: string;
  secret: string;
  eventId: string;
  requestId: string;
  query: unknown;
  body: unknown;
  json: boolean;
}
export function eventInput(delivery: Delivery, test: boolean): JsonObject {
  const { method, eventId, requestId, query, body, secret, json } = delivery;
  const invalid = () => new WebhookError(400, "Invalid webhook payload.");
  if ((!test || eventId) && !/^[a-zA-Z0-9_.:-]{1,128}$/.test(eventId))
    throw new WebhookError(400, "Supply a valid X-Event-Id.");
  if (method === "POST" && !json)
    throw new WebhookError(415, "Use application/json.");
  if (
    !object(query) ||
    Object.keys(query).length > 40 ||
    Object.entries(query).some(
      ([key, value]) =>
        !/^[\w-]{1,64}$/.test(key) ||
        typeof value !== "string" ||
        value.length > 2048 ||
        /^(?:authorization|cookie|password|secret|token|api[_-]?key|access[_-]?token|x-webhook-secret)$/i.test(
          key,
        ),
    )
  )
    throw invalid();
  if (method === "POST" && !object(body)) throw invalid();
  if (method === "GET" && body !== undefined) throw invalid();
  const headers: JsonObject = {};
  if (requestId && /^[\w.:-]{1,128}$/.test(requestId))
    headers["x-request-id"] = requestId;
  if (method === "POST") headers["content-type"] = "application/json";
  const input: JsonObject = {
    method,
    eventId,
    query: { ...query },
    headers,
    body: object(body) ? body : {},
  };
  try {
    checkJson(input);
  } catch {
    throw invalid();
  }
  const serialized = JSON.stringify(input);
  if (Buffer.byteLength(serialized) > 65536)
    throw new WebhookError(413, "Webhook event exceeds 64 KiB.");
  if (secret && serialized.includes(JSON.stringify(secret).slice(1, -1)))
    throw invalid();
  return input;
}
