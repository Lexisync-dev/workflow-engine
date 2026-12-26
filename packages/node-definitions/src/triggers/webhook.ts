import type { NodeDefinition } from "../core/node-definition";
import { invalid, validCredentialId } from "../core/validation";

export function validateWebhook(config: Record<string, string>, draft = false) {
  if (!["GET", "POST"].includes(config.method)) invalid("Choose GET or POST.");
  if (
    (!draft || config.credentialId) &&
    !validCredentialId(config.credentialId)
  )
    invalid("Choose a webhook secret.");
}
export const webhookDefinition = {
  type: "webhook",
  category: "triggers",
  name: "Webhook Trigger",
  color: "#007e70",
  version: 1,
  ports: ["out"],
  properties: [
    { key: "method", label: "Method", options: { POST: "POST", GET: "GET" } },
    {
      key: "credentialId",
      control: "webhookCredential",
      label: "Webhook secret",
    },
  ],
  defaults: { method: "POST", credentialId: "" },
  hint: "Send X-Webhook-Secret and a unique X-Event-Id. Use $json.body or $json.query in downstream expressions.",
  validate(config) {
    validateWebhook(config);
  },
} satisfies NodeDefinition;
