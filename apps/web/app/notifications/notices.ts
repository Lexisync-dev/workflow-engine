import type {
  CredentialMetadata,
  Dependency,
  WorkspaceRun,
} from "@workflow/contracts";
export type Notice = {
  id: string;
  title: string;
  detail: string;
  href?: string;
  run?: WorkspaceRun;
  attention: boolean;
};
export function notices(
  runs: WorkspaceRun[],
  credentials: CredentialMetadata[],
  references: Dependency[],
  now: number,
) {
  const rows: Notice[] = [];
  for (const c of credentials) {
    if (!c.revokedAt && now - Date.parse(c.updatedAt) > 90 * 86400000)
      rows.push({
        id: `rotate:${c.id}:${c.revision}`,
        title: c.name,
        detail: "Review rotation · over 90 days old",
        href: "/credentials",
        attention: true,
      });
  }
  for (const r of references)
    if (r.broken)
      rows.push({
        id: `binding:${r.workflowId}:${r.version}:${r.node}`,
        title: r.workflow,
        detail: `${r.active ? "Active" : "Latest"} v${r.version} · ${r.kind} · missing or unavailable reference`,
        href: "/dependencies",
        attention: true,
      });
  for (const run of runs) {
    if (!run.finishedAt && !run.wait?.breakpoint) continue;
    rows.push({
      id: `run:${run.id}:${run.status}:${run.wait?.nodeKey ?? ""}:${!!run.wait?.failure}`,
      title: run.workflowName,
      run,
      detail: run.wait?.failure
        ? "Held on failure"
        : run.wait?.breakpoint
          ? `Paused before ${run.wait.nodeKey}`
          : run.status,
      attention: run.status === "failed" || !!run.wait?.breakpoint,
    });
  }
  return rows;
}
export function readIds(text: string | null): string[] {
  try {
    const items = JSON.parse(text ?? "[]");
    return Array.isArray(items)
      ? items.filter((i) => typeof i === "string").slice(-1000)
      : [];
  } catch {
    return [];
  }
}
