import type { CredentialMetadata, HttpTarget } from "@workflow/contracts";
import { tile, toDraft, wire } from "../workflow-builder/model/graph";
export function probeDraft(row: CredentialMetadata, target: HttpTarget) {
  if (
    row.revokedAt ||
    target.method !== "GET" ||
    target.credentialId !== row.id ||
    target.kind !== row.kind
  )
    throw Error("Choose an approved GET endpoint.");
  const get = tile("httpRequest", "probe", 270, 0, "Check connection");
  Object.assign(get.data.config, { credentialId: row.id, url: target.url });
  const start = tile("manual", "start", 0, 0);
  start.data.config.json = "{}";
  return toDraft({
    name: `Connection check · ${row.name}`,
    nodes: [start, get],
    edges: [wire("start", "probe")],
  });
}
