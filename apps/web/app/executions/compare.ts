import type { RunDetail } from "@workflow/contracts";

type Step = RunDetail["nodes"][number];
export function recorded(node?: Step) {
  if (!node) return null;
  return {
    kind: node.kind,
    label: node.label,
    inputs: node.inputs,
    reusedFrom: node.reusedFrom,
    attempts: node.attempts.map(({ status, output, errorMessage }) => ({
      status,
      output,
      errorMessage,
    })),
  };
}
export function differences(
  a: unknown,
  b: unknown,
  path = "$",
  out: string[] = [],
): string[] {
  if (a === b || out.length >= 51) return out;
  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    Array.isArray(a) === Array.isArray(b)
  ) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (out.length >= 51) break;
      differences(
        Object.hasOwn(a, key) ? Reflect.get(a, key) : undefined,
        Object.hasOwn(b, key) ? Reflect.get(b, key) : undefined,
        `${path}[${JSON.stringify(key)}]`,
        out,
      );
    }
  } else out.push(path);
  return out;
}
export function compareNodes(a: Step[], b: Step[]) {
  const left = new Map(a.map((n) => [n.id, n])),
    right = new Map(b.map((n) => [n.id, n]));
  return Array.from(new Set([...left.keys(), ...right.keys()]), (id) => {
    const before = left.get(id),
      after = right.get(id);
    return {
      id,
      before,
      after,
      fields: differences(recorded(before), recorded(after)),
      route:
        !!before?.attempts.length !== !!after?.attempts.length ||
        differences(
          before?.inputs.map((i) => [i.source, i.sourcePort, i.targetPort]),
          after?.inputs.map((i) => [i.source, i.sourcePort, i.targetPort]),
        ).length > 0,
    };
  });
}
