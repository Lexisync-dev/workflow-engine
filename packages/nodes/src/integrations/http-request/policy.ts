import {
  httpMethods,
  validCredentialId,
  validHttpUrl,
} from "@workflow/node-definitions";
import type { HttpTarget } from "@workflow/types";

// URLs come only from trusted deployment configuration. Never interpolate workflow data.
export function parseHttpTargets(raw: string, local: boolean): HttpTarget[] {
  try {
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length > 100) throw new Error();
    const targets: HttpTarget[] = [];
    for (const entry of entries) {
      const {
        url,
        method,
        credentialId = "",
        kind = null,
        response = "status",
      } = entry;
      if (
        Object.keys(entry).some(
          (k) =>
            !["url", "method", "credentialId", "kind", "response"].includes(k),
        ) ||
        typeof url !== "string" ||
        !validHttpUrl(url) ||
        (!local && !url.startsWith("https://")) ||
        typeof method !== "string" ||
        !Object.hasOwn(httpMethods, method) ||
        (response !== "status" && response !== "json") ||
        (kind === null
          ? credentialId !== ""
          : (kind !== "bearer" && kind !== "apiKey") ||
            !validCredentialId(credentialId)) ||
        approvedTarget(targets, { url, method, credentialId })
      )
        throw new Error();
      targets.push({ url, method, credentialId, kind, response });
    }
    return targets;
  } catch {
    throw new Error("Invalid WORKFLOW_HTTP_TARGETS configuration.");
  }
}

export function approvedTarget(
  targets: HttpTarget[],
  config: Record<string, unknown>,
) {
  return targets.find(
    (t) =>
      t.method === config.method &&
      t.url === config.url &&
      t.credentialId === config.credentialId,
  );
}
