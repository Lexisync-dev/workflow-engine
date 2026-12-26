import type { CredentialList, PlaygroundGraph } from "@workflow/contracts";
import { isTrigger } from "@workflow/node-definitions";
export type Warning = { nodeId: string; message: string };
export function diagnostics(
  graph: PlaygroundGraph,
  vault?: CredentialList,
  targets?: ReadonlyArray<{
    url: string;
    method: string;
    credentialId?: string | null;
  }>,
) {
  const result: Warning[] = [];
  const reachable = new Set<string>();
  const links = new Map<string, string[]>();
  for (const e of graph.edges) {
    const next = links.get(e.source) ?? [];
    next.push(e.target);
    links.set(e.source, next);
  }
  for (const n of graph.nodes) if (isTrigger(n.kind)) reachable.add(n.id);
  for (const id of reachable)
    for (const child of links.get(id) ?? []) reachable.add(child);
  for (const { id, kind, config } of graph.nodes) {
    const warn = (message: string) => result.push({ nodeId: id, message });
    if (!reachable.has(id))
      warn("Unreachable. Connect this branch to a trigger.");
    if (kind !== "httpRequest" && kind !== "webhook") continue;
    const credential = config.credentialId;
    if (
      credential &&
      vault &&
      (!vault.enabled ||
        !vault.credentials.some(
          (c) =>
            c.id === credential &&
            !c.revokedAt &&
            (kind !== "webhook" || c.kind === "webhook"),
        ))
    )
      warn("Missing or revoked credential. Choose an active replacement.");
    if (
      kind === "httpRequest" &&
      targets &&
      !targets.some(
        (t) =>
          t.url === config.url &&
          t.method === config.method &&
          (t.credentialId ?? "") === (credential ?? ""),
      )
    )
      warn(
        "Choose an approved endpoint and matching credential in HTTP settings.",
      );
  }
  return result;
}
