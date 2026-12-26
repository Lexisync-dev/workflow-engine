import type {
  PlaygroundGraph,
  PlaygroundResult,
  RunDetail,
} from "@workflow/contracts";
import type { PreviewSnapshot } from "@workflow/expression-editor";
import type { ExpressionContext } from "@workflow/expressions";
import { object, validateTriggerInput } from "@workflow/node-definitions";

export {
  type PreviewSnapshot,
  previewContext,
  previewExpression,
} from "@workflow/expression-editor";

type Json = ExpressionContext["json"];
type Outputs = NonNullable<PlaygroundResult["attempts"][number]["output"]>;
export type PreviewState = {
  fixtures?: { node: string; name: string; input: string; output: string }[];
  source: "sample" | "test" | "history" | "pinned" | "path";
  path?: PreviewSnapshot;
  pinned?: PreviewSnapshot;
  sample?: string;
  overrideInput?: boolean;
  test?: PreviewSnapshot;
  history?: PreviewSnapshot;
};

function recordPort(
  snapshot: PreviewSnapshot,
  id: string,
  port: string,
  value: Json,
) {
  snapshot.namedInputs ??= new Map();
  const named = snapshot.namedInputs;
  const values = named.get(id) ?? [];
  values.push({ port, value });
  named.set(id, values);
}
function singleOutput(snapshot: PreviewSnapshot, id: string, ports: Outputs) {
  snapshot.ports ??= new Map();
  snapshot.ports.set(id, ports);
  const values = Object.values(ports);
  if (values.length === 1) snapshot.outputs.set(id, values[0]);
}

export function historySnapshot(run: RunDetail): PreviewSnapshot {
  const snapshot: PreviewSnapshot = {
    label: `Run ${run.id.slice(0, 8)} · v${run.versionNo}`,
    executionId: run.id,
    inputs: new Map(),
    outputs: new Map(),
  };
  for (const node of run.nodes) {
    for (const input of node.inputs)
      if (input.targetPort)
        recordPort(snapshot, node.id, input.targetPort, input.value);
    if (node.inputs.length === 1 && !node.inputs[0].targetPort)
      snapshot.inputs.set(node.id, node.inputs[0].value);
    const ports = node.attempts.find((a) => a.status === "succeeded")?.output;
    if (ports) singleOutput(snapshot, node.id, ports);
  }
  return snapshot;
}

// Test responses contain emitted ports. Reconstruct the input from the tested
// edges, never from connections the user may have changed since the test.
export function testSnapshot(
  graph: PlaygroundGraph,
  result: PlaygroundResult,
): PreviewSnapshot {
  const snapshot: PreviewSnapshot = {
    label: "Last test",
    executionId: result.executionId,
    inputs: new Map(),
    outputs: new Map(),
  };
  const attempted = new Set(result.attempts.map((a) => a.nodeKey));
  for (const { nodeKey, status, output } of result.attempts) {
    if (status !== "succeeded" || !output) continue;
    singleOutput(snapshot, nodeKey, output);
    for (const { source, sourcePort, target, targetPort } of graph.edges) {
      if (
        source === nodeKey &&
        attempted.has(target) &&
        Object.hasOwn(output, sourcePort)
      ) {
        if (targetPort && targetPort !== "in")
          recordPort(snapshot, target, targetPort, output[sourcePort]);
        else snapshot.inputs.set(target, output[sourcePort]);
      }
    }
  }
  return snapshot;
}

export function previewSource(state: PreviewState, trigger: string) {
  const sample = state.sample ?? trigger;
  const snapshot = state.source === "sample" ? undefined : state[state.source];
  return {
    sample,
    snapshot,
    source: snapshot ?? sample,
    override: state.overrideInput ? sample : undefined,
  };
}

// Pins belong only to this editor session. Each port remains available to
// inspect even when the expression language cannot resolve a single output.
export function togglePin(
  state: PreviewState,
  id: string,
  current = state.source === "sample" ? undefined : state[state.source],
): Partial<PreviewState> {
  const pins: PreviewSnapshot = {
    label: "Pinned data",
    inputs: new Map(state.pinned?.inputs),
    namedInputs: new Map(state.pinned?.namedInputs),
    outputs: new Map(state.pinned?.outputs),
    ports: new Map(state.pinned?.ports),
  };
  if (pins.ports?.has(id)) {
    pins.ports.delete(id);
    pins.inputs.delete(id);
    pins.outputs.delete(id);
    pins.namedInputs?.delete(id);
    return pins.ports.size
      ? { pinned: pins }
      : {
          pinned: undefined,
          source: state.source === "pinned" ? "sample" : state.source,
        };
  }
  const ports = current?.ports?.get(id);
  if (!current || !ports) return {};
  singleOutput(pins, id, ports);
  const input = current.inputs.get(id);
  if (input !== undefined) pins.inputs.set(id, input);
  const named = current.namedInputs?.get(id);
  if (named) pins.namedInputs?.set(id, named);
  return { pinned: pins };
}

export function applyFixture(
  state: PreviewState,
  id: string,
  input: string,
  output: string,
  allowed: string[],
): Partial<PreviewState> {
  const data = validateTriggerInput(JSON.parse(input));
  const ports = JSON.parse(output);
  if (
    !object(ports) ||
    !Object.keys(ports).length ||
    Object.keys(ports).some((key) => !allowed.includes(key))
  )
    throw Error("Use a known output port.");
  validateTriggerInput(ports);
  const clean = state.pinned?.ports?.has(id)
    ? togglePin(state, id).pinned
    : state.pinned;
  const current: PreviewSnapshot = {
    label: "Fixture",
    inputs: new Map([[id, data]]),
    outputs: new Map(),
    ports: new Map([[id, ports]]),
  };
  return {
    ...togglePin({ ...state, pinned: clean }, id, current),
    source: "pinned",
  };
}
