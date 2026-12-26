import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { referenceOptions } from "../features/workflow-builder/expressions/expression-editor";
import {
  historySnapshot,
  previewExpression,
  testSnapshot,
} from "../features/workflow-builder/expressions/expression-preview";
import { FieldMapper } from "../features/workflow-builder/expressions/FieldMapper";
import {
  createFieldDrag,
  mapField,
  mappingSources,
  outputFields,
  pageSize,
} from "../features/workflow-builder/expressions/field-mapping";
import { serialize, toDraft } from "../features/workflow-builder/model/graph";
import { orderStarter } from "../features/workflow-builder/model/order-starter";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

const draft = orderStarter();
const { upstream, ancestors } = referenceOptions("price", draft);
const root = "$node['order'].json";
const output = {
  items: [{ "unit price": 17, "a}}b": false }],
  note: "private marker",
  constructor: "reserved",
};
const recorded = testSnapshot(serialize(draft), {
  executionId: "preview",
  attempts: [
    { nodeKey: "order", status: "succeeded", output: { out: output } },
    { nodeKey: "price", status: "succeeded", output: { out: { extra: true } } },
    {
      nodeKey: "other",
      status: "succeeded",
      output: { out: { unrelated: true } },
    },
  ],
});
const history = historySnapshot({
  id: "test-run",
  versionNo: 2,
  nodes: [
    {
      id: "order",
      inputs: [],
      reusedFrom: "previous",
      attempts: [{ status: "succeeded", output: { out: output } }],
    },
    { id: "price", inputs: [{ value: output }], attempts: [] },
    { id: "skipped", inputs: [], attempts: [] },
    {
      id: "many",
      inputs: [],
      attempts: [{ status: "succeeded", output: { a: {}, b: {} } }],
    },
  ],
});

test("only connected nodes with a single recorded output supply fields", () => {
  expect(mappingSources(upstream, recorded)).toEqual([
    { id: "order", label: "New order" },
  ]);
  expect(
    mappingSources([...upstream, { id: "skipped" }, { id: "many" }], history),
  ).toEqual(upstream);
  expect(
    outputFields(recorded, upstream, "$node['other'].json", "", 0).fields,
  ).toEqual([]);
  expect(
    outputFields(recorded, upstream, root, "", 0).fields.map((f) => f.key),
  ).toEqual(["items", "note"]);
});

test("nested array paths and quoted fields round-trip through both preview sources", () => {
  for (const snapshot of [recorded, history]) {
    const [items] = outputFields(snapshot, upstream, root, "tem", 0).fields;
    const [first] = outputFields(snapshot, upstream, items.path, "", 0).fields;
    const [price, flag] = outputFields(
      snapshot,
      upstream,
      first.path,
      "",
      0,
    ).fields;
    expect(price.path).toBe(`${root}.items[0]["unit price"]`);
    for (const [field, result] of [
      [price, "17"],
      [flag, "false"],
    ]) {
      const mapped = mapField("{{ $json }}", field.path, ancestors);
      expect(
        previewExpression(mapped.text, "price", ancestors, snapshot).text,
      ).toBe(result);
    }
  }
});

test("filter and paging reach keys beyond autocomplete's first forty", () => {
  const snapshot = {
    ...recorded,
    outputs: new Map([
      [
        "order",
        Object.fromEntries(
          Array.from({ length: 52 }, (_, i) => [`field${i}`, i]),
        ),
      ],
    ]),
  };
  const first = outputFields(snapshot, upstream, root, "", 0);
  expect(first.more).toBe(true);
  expect(first.fields).toHaveLength(pageSize);
  expect(outputFields(snapshot, upstream, root, "", 1).fields.at(-1).key).toBe(
    "field51",
  );
  expect(
    outputFields(snapshot, upstream, root, "IELD51", 0).fields[0].key,
  ).toBe("field51");
});

test("field drops keep transfer data opaque, reject stale and foreign drops and clear after use", () => {
  const drag = createFieldDrag();
  const transfer = {
    types: [],
    setData(type, data) {
      this.types.push(type);
      this.data = data;
    },
  };
  const path = `${root}.note`;
  drag.start(path, history, transfer);
  expect(transfer.effectAllowed).toBe("copy");
  expect(transfer.data).toBe("field");
  expect(drag.accepts(transfer)).toBe(true);
  expect(createFieldDrag().accepts(transfer)).toBe(false);
  expect(drag.drop(transfer, recorded)).toBeUndefined();
  drag.start(path, history, transfer);
  drag.cancel();
  expect(drag.accepts(transfer)).toBe(false);
  drag.start(path, history, transfer);
  expect(drag.drop(transfer, history)).toBe(path);
  expect(drag.drop(transfer, history)).toBeUndefined();
});

test("insertion respects selection, active expressions, neighboring text and limits", () => {
  const path = `${root}.note`;
  const token = `{{ ${path} }}`;
  expect(mapField("A old B", path, ancestors, { start: 2, end: 5 })).toEqual({
    text: `A ${token} B`,
    caret: 2 + token.length,
  });
  expect(
    mapField("A {{ $json['a}}b'] }} B {{ $execution.id }}", path, ancestors, {
      start: 8,
      end: 8,
    }).text,
  ).toBe(`A ${token} B {{ $execution.id }}`);
  expect(mapField("Cost: ", path, ancestors).text).toBe(`Cost: ${token}`);
  expect(mapField("{{ $json.foo }}", path, []).error).toContain("upstream");
  expect(mapField("x".repeat(4096), path, ancestors).error).toContain("4096");
});

test("one undo restores the prior value, saved config includes only a reference", () => {
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  actions.select("price");
  actions.setPreview({ source: "history", history });
  const original = getState().nodes.find((n) => n.id === "price").data;
  const mapped = mapField(original.config.value, `${root}.note`, ancestors);
  actions.updateSelected({
    ...original,
    config: { ...original.config, value: mapped.text },
  });
  expect(
    toDraft(getState()).nodes.find((n) => n.id === "price").config.value,
  ).toBe(mapped.text);
  expect(JSON.stringify(toDraft(getState()))).not.toContain("private marker");
  actions.undo();
  expect(getState().nodes.find((n) => n.id === "price").data.config.value).toBe(
    original.config.value,
  );
  actions.redo();
  expect(getState().nodes.find((n) => n.id === "price").data.config.value).toBe(
    mapped.text,
  );
});

test("mapper renders draggable buttons and nested navigation without output values", () => {
  const render = (snapshot) =>
    renderToStaticMarkup(createElement(FieldMapper, { upstream, snapshot }));
  expect(render()).toContain("Run Test");
  const html = render(history);
  expect(html).toContain('draggable="true"');
  expect(html).toContain("Explore items");
  expect(html).toContain("New order");
  expect(html).not.toContain("private marker");
});

import { mappingSnapshot } from "../features/workflow-builder/expressions/field-mapping";

test("map nested sample or overridden input without changing recorded outputs", () => {
  const sample = mappingSnapshot("x", '{"items":[{"price":12}]}');
  expect(outputFields(sample, [], "$json.items[0]", "", 0).fields[0].path).toBe(
    "$json.items[0].price",
  );
  expect(mappingSnapshot("x", "invalid")).toBeUndefined();
  const original = {
    inputs: new Map([["x", { n: 1 }]]),
    outputs: new Map([["y", { ok: true }]]),
  };
  const mapped = mappingSnapshot("x", original, '{"n":2}');
  expect(mapped.inputs.get("")).toEqual({ n: 2 });
  expect(original.inputs.has("")).toBe(false);
  expect(mapped.outputs).toBe(original.outputs);
});

test("preview actions isolate editor sessions and clear sample overrides on source changes", () => {
  const first = createBuilderStore(orderStarter());
  const second = createBuilderStore(orderStarter());
  const { setPreview, clearPreview } = first.getState().actions;
  setPreview({ overrideInput: true, sample: '{"hours":42}' });
  setPreview({ source: "history" });
  expect(first.getState().preview.overrideInput).toBe(false);
  expect(second.getState().preview).toEqual({ source: "sample" });
  clearPreview();
  expect(first.getState().preview).toEqual({ source: "sample" });
});
