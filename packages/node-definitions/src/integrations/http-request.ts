import type { NodeDefinition } from "../core/node-definition";
import { valueMode } from "../core/node-property";
import { checkJson, invalid, isExpression } from "../core/validation";

export const httpMethods = {
  GET: "GET",
  POST: "POST",
  PUT: "PUT",
  PATCH: "PATCH",
  DELETE: "DELETE",
};
export function hasRequestBody(method: string) {
  return ["POST", "PUT", "PATCH"].includes(method);
}
export function validHttpUrl(raw: string) {
  try {
    const url = new URL(raw);
    return (
      raw.length <= 2048 &&
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && url.hostname === "127.0.0.1")) &&
      raw === url.origin + url.pathname
    );
  } catch {
    return false;
  }
}
export function validCredentialId(value: unknown) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}
export function validateHttpDraft(config: Record<string, string>) {
  if (!Object.hasOwn(httpMethods, config.method))
    invalid("Choose an HTTP method.");
  if (config.url && !validHttpUrl(config.url))
    invalid(
      "Choose an approved URL without query parameters or embedded credentials.",
    );
  if (config.credentialId && !validCredentialId(config.credentialId))
    invalid("Choose a saved credential.");
  if (
    !hasRequestBody(config.method) &&
    (config.value !== "" || config.valueMode !== "fixed")
  )
    invalid("This method does not accept a body.");
}
export const httpRequestDefinition = {
  type: "httpRequest",
  name: "HTTP Request",
  category: "integrations",
  version: 1,
  color: "#087e91",
  ports: ["out"],
  defaults: {
    method: "GET",
    url: "",
    credentialId: "",
    valueMode: "fixed",
    value: "",
  },
  properties: [
    { key: "method", label: "Method", options: httpMethods },
    { key: "url", label: "Endpoint" },
    { key: "credentialId", label: "Credential" },
    valueMode,
    { key: "value", label: "JSON body", multiline: true },
  ],
  hint: "Runs only after publishing. Each new run sends a real request. Use credentials for secrets.",
  validate(config) {
    validateHttpDraft(config);
    if (!config.url) invalid("Choose an approved endpoint.");
    if (!hasRequestBody(config.method) || isExpression(config)) return;
    try {
      checkJson(JSON.parse(config.value));
    } catch {
      invalid("Enter a valid JSON body.");
    }
  },
} satisfies NodeDefinition;
