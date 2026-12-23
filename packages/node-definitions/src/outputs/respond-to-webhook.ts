import type { Json } from "@workflow/types";
import type { NodeDefinition } from "../core/node-definition";
import { valueMode } from "../core/node-property";
import { checkJson, invalid, isExpression, object } from "../core/validation";

function json(source: string) {
  try {
    return JSON.parse(source) as Json;
  } catch {
    invalid("Enter valid JSON for the response body and headers.");
  }
}

export function responseHeaders(value: unknown) {
  if (!object(value) || Object.keys(value).length > 8)
    invalid("Provide up to eight response headers as a JSON object.");
  const headers: Record<string, string> = {};
  for (const [key, field] of Object.entries(value)) {
    const name = key.toLowerCase();
    if (
      !/^x-workflow-[a-z0-9-]{1,48}$/.test(name) ||
      Object.hasOwn(headers, name) ||
      typeof field !== "string" ||
      !/^[ -~]{1,256}$/.test(field)
    )
      invalid(
        "Use unique X-Workflow-* headers with 1–256 printable ASCII characters.",
      );
    headers[name] = field;
  }
  return headers;
}
export function responseStatus(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[245][0-9]{2}$/.test(value) ||
    ["204", "205"].includes(value)
  )
    invalid("Choose a 2xx, 4xx or 5xx status that allows a JSON body.");
  return Number(value);
}
export function responseBody(value: Json) {
  checkJson(value);
  if (new TextEncoder().encode(JSON.stringify(value)).length > 65536)
    invalid("The webhook response body exceeds 64 KiB.");
  return value;
}

export const respondToWebhookDefinition: NodeDefinition = {
  type: "respondToWebhook",
  category: "outputs",
  ports: [],
  version: 1,
  name: "Respond to Webhook",
  color: "#127895",
  defaults: {
    status: "200",
    headers: "{}",
    valueMode: "fixed",
    value: '{"ok":true}',
  },
  properties: [
    { key: "status", control: "integer", label: "HTTP status" },
    valueMode,
    {
      key: "value",
      expressionMode: "valueMode",
      label: "Response body (JSON)",
      multiline: true,
    },
    { key: "headers", label: "X-Workflow-* headers (JSON)", multiline: true },
  ],
  hint: "Return JSON to the live caller. Use an expression such as {{ $json.body }} for dynamic data. If the run pauses or takes over 10 seconds, the caller receives 202.",
  validate(config) {
    responseStatus(config.status);
    responseHeaders(json(config.headers));
    if (!isExpression(config)) responseBody(json(config.value));
  },
};
