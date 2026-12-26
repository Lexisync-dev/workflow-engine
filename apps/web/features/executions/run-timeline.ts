import type { RunDetail } from "@workflow/contracts";

export function timeline(run: RunDetail) {
  return run.nodes
    .flatMap((node) => node.attempts.map((attempt) => ({ node, attempt })))
    .sort(
      (a, b) =>
        Date.parse(a.attempt.startedAt) - Date.parse(b.attempt.startedAt),
    );
}

export function frame(run: RunDetail, index: number) {
  const steps = timeline(run);
  const visible = steps.slice(0, index + 1);
  const latest = new Map(visible.map((step) => [step.node.id, step.attempt]));
  const states = new Map(
    run.nodes.map((node) => [
      node.id,
      latest.get(node.id)?.status ??
        (node.attempts.length ? "pending" : "skipped"),
    ]),
  );
  function traversed(source: string, port: string, target: string) {
    const output = latest.get(source)?.output;
    return latest.has(target) && !!output && Object.hasOwn(output, port);
  }
  return { steps, current: steps[index], states, traversed };
}
