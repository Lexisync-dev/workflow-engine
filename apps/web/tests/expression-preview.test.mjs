import { expect, test } from "bun:test";
import {
  historySnapshot,
  previewExpression,
  testSnapshot,
} from "../features/workflow-builder/expressions/expression-preview";
import {
  cleanDraft,
  example,
  serialize,
  toDraft,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

const sample = JSON.stringify({
  total: 0,
  active: false,
  items: [null],
  note: "{{ $execution.id }}",
});
const read = (value, source = sample) =>
  previewExpression(value, "price", ["order", "route"], source);

test("samples preserve types and never re-evaluate embedded expressions", () => {
  for (const [value, type, text] of [
    ["{{ $json.total }}", "number", "0"],
    ["{{ $json.active }}", "boolean", "false"],
    ["{{ $json.items[0] }}", "null", "null"],
    ["{{ $json.note }}", "string", '"{{ $execution.id }}"'],
    ["Run {{ $execution.id }}", "string", '"Run sample"'],
  ])
    expect(read(value)).toMatchObject({ type, text });
  expect(read("{{ $json.items }}").type).toBe("array");
  expect(read("{{ $json }}").type).toBe("object");
  expect(read("{{ $json.total }}", '{"total":12}').text).toBe("12");
  expect(
    read("{{ $json }}", JSON.stringify({ text: "x".repeat(5000) })).truncated,
  ).toBe(true);
});

test("invalid samples and references give bounded errors without exposing input text", () => {
  for (const input of ['{"private":', "null", "[1]", '{"n":1e999}']) {
    const result = read("{{ $json }}", input);
    expect(result.error).toContain("JSON");
    expect(result.error).not.toContain("private");
  }
  expect(read("{{ $node['order'].json }}").error).toContain("Test");
  expect(read("{{ $json.missing }}").error).toContain("Missing");
  expect(read("{{ $json.__proto__ }}").error).toContain("Reserved");
  expect(read("{{ $json.map() }}").error).toBeString();
});

const success = (nodeKey, output) => ({ nodeKey, status: "succeeded", output });
test("test snapshots route only emitted ports and retain inputs at failed steps", () => {
  const graph = {
    edges: [
      { source: "route", sourcePort: "yes", target: "price" },
      { source: "route", sourcePort: "no", target: "skip" },
    ],
  };
  const shot = testSnapshot(graph, {
    executionId: "test-id",
    attempts: [
      success("order", { out: { total: 1 } }),
      success("route", { yes: { total: 4 } }),
      { nodeKey: "price", status: "failed", output: null },
    ],
  });
  graph.edges[0].target = "other";
  expect(
    read(
      "{{ $node['order'].json.total }} / {{ $json.total }} / {{ $execution.id }}",
      shot,
    ).text,
  ).toBe('"1 / 4 / test-id"');
  expect(previewExpression("{{ $json }}", "skip", [], shot).error).toContain(
    "skipped",
  );
  expect(shot.inputs.has("other")).toBe(false);
  expect(read("{{ $node['other'].json }}", shot).error).toContain("upstream");
});

function recorded() {
  return historySnapshot({
    id: "recorded-id",
    versionNo: 2,
    nodes: [
      {
        id: "order",
        inputs: [],
        reusedFrom: "older",
        attempts: [success("order", { out: { value: 0 } })],
      },
      { id: "route", inputs: [], attempts: [] },
      { id: "price", inputs: [{ value: { value: 5 } }], attempts: [] },
    ],
  });
}
test("history uses captured input, retry outputs and run ID without guessing skipped or multi-port output", () => {
  const shot = recorded();
  expect(
    read(
      "{{ $node['order'].json.value }} {{ $json.value }} {{ $execution.id }}",
      shot,
    ).text,
  ).toBe('"0 5 recorded-id"');
  expect(read("{{ $node['route'].json }}", shot).error).toContain("skipped");
  expect(
    testSnapshot(
      { edges: [] },
      { attempts: [success("order", { a: 1, b: 2 })] },
    ).outputs.has("order"),
  ).toBe(false);
  expect(
    previewExpression("{{ $node['order'].json }}", "price", [], shot).error,
  ).toContain("connected upstream");
});

test("preview state survives draft edits and undo but never enters drafts or another workspace", () => {
  const draft = example();
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  actions.setPreview({ sample, source: "history", history: recorded() });
  expect(getState().dirty).toBe(false);
  expect(getState().canUndo).toBe(false);
  actions.rename("Test");
  actions.undo();
  expect(getState().preview.history.executionId).toBe("recorded-id");
  for (const fn of [serialize, cleanDraft, toDraft])
    expect(fn(getState())).toEqual(fn(draft));
  expect(createBuilderStore(draft).getState().preview).toEqual({
    source: "sample",
  });
  actions.clearPreview();
  expect(getState().preview).toEqual({ source: "sample" });
});

test("sample overrides only current input while keeping run outputs and execution identity", () => {
  const shot = recorded();
  const value =
    "{{ $json.value }} {{ $node['order'].json.value }} {{ $execution.id }}";
  expect(
    previewExpression(value, "price", ["order"], shot, '{"value":22}').text,
  ).toBe('"22 0 recorded-id"');
  expect(read(value, shot).text).toBe('"5 0 recorded-id"');
  expect(
    previewExpression("{{ $node['order'].json.value }}", "new", ["order"], shot)
      .text,
  ).toBe("0");
  expect(
    previewExpression("{{ $json }}", "new", ["order"], shot).error,
  ).toContain("No recorded input");
});

test("multi-port data is inspectable without making ambiguous references available", () => {
  const output = { yes: { ok: true }, no: { ok: false } };
  const test = testSnapshot(
    { edges: [] },
    { attempts: [{ nodeKey: "source", status: "succeeded", output }] },
  );
  const history = historySnapshot({
    id: "history1",
    versionNo: 1,
    nodes: [
      { id: "source", inputs: [], attempts: [{ status: "succeeded", output }] },
    ],
  });
  for (const snapshot of [test, history]) {
    expect(snapshot.ports.get("source")).toEqual(output);
    expect(snapshot.outputs.has("source")).toBe(false);
  }
});

test("pinning survives newer tests without changing the recorded snapshot", async () => {
  const { togglePin } = await import(
    "../features/workflow-builder/expressions/expression-preview"
  );
  const test = testSnapshot(
    { edges: [] },
    {
      attempts: [
        {
          nodeKey: "order",
          status: "succeeded",
          output: { out: { total: 42 } },
        },
      ],
    },
  );
  const { pinned } = togglePin({ source: "test", test }, "order");
  expect(pinned.outputs.get("order")).toEqual({ total: 42 });
  const next = togglePin({ source: "pinned", pinned }, "order");
  expect(next.source).toBe("sample");
  expect(next.pinned).toBeUndefined();
  expect(test.outputs.has("order")).toBe(true);
});

test("pin the isolated result and its input instead of a previous workflow output", async () => {
  const { togglePin } = await import(
    "../features/workflow-builder/expressions/expression-preview"
  );
  const isolated = testSnapshot(
    { edges: [{ source: "sample", sourcePort: "out", target: "math" }] },
    {
      attempts: [
        {
          nodeKey: "sample",
          status: "succeeded",
          output: { out: { total: 5 } },
        },
        {
          nodeKey: "math",
          status: "succeeded",
          output: { out: { total: 10 } },
        },
      ],
    },
  );
  const state = { source: "sample", sample: '{"total":5}' };
  const { pinned } = togglePin(state, "math", isolated);
  expect(pinned.inputs.get("math")).toEqual({ total: 5 });
  expect(pinned.ports.get("math")).toEqual({ out: { total: 10 } });
  expect(pinned.outputs.has("sample")).toBe(false);
  expect(state.pinned).toBeUndefined();
});
