import type { NodeDefinition } from "../core/node-definition";
import { valueMode } from "../core/node-property";
import {
  checkJson,
  invalid,
  isExpression,
  validCredentialId,
} from "../core/validation";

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
    { ...valueMode, when: { key: "method", values: ["POST", "PUT", "PATCH"] } },
    {
      key: "value",
      when: { key: "method", values: ["POST", "PUT", "PATCH"] },
      expressionMode: "valueMode",
      label: "JSON body",
      multiline: true,
    },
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
