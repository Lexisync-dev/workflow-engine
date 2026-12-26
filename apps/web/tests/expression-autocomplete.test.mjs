import { expect, test } from "bun:test";
import { completeFields } from "@workflow/expressions";
import { applyCompletion } from "../features/workflow-builder/expressions/expression-editor";
import {
  previewContext,
  previewSource,
} from "../features/workflow-builder/expressions/expression-preview";

function complete(marked, state = { source: "sample" }) {
  const data = previewSource(state, '{"order":{"total":5},"unit price":10}');
  const context = previewContext("current", data.source, data.override);
  const value = marked.replace("|", "");
  return completeFields(value, marked.indexOf("|"), context, ["order"]).map(
    (item) => applyCompletion(value, item),
  );
}
test("accepting fields preserves interpolation, suffixes and the caret", () => {
  const [item] = complete("A {{ $json.or|d.total }} B {{ $execution.id }}");
  expect(item.text).toBe("A {{ $json.order.total }} B {{ $execution.id }}");
  expect(item.text.slice(0, item.caret)).toBe("A {{ $json.order");
  expect(complete("{{ $json.u|")[0]).toEqual({
    text: '{{ $json["unit price"] }}',
    caret: 22,
  });
});
test("sample overrides affect current input suggestions only", () => {
  const snapshot = {
    inputs: new Map([["current", { captured: 1 }]]),
    outputs: new Map([["order", { initial: 2 }]]),
  };
  for (const source of ["test", "history"]) {
    const state = { source, [source]: snapshot, sample: '{"custom":true}' };
    expect(complete("{{ $json.| }}", state)[0].text).toBe(
      "{{ $json.captured }}",
    );
    state.overrideInput = true;
    expect(complete("{{ $json.| }}", state)[0].text).toBe("{{ $json.custom }}");
    expect(complete("{{ $node['order'].json.| }}", state)[0].text).toBe(
      "{{ $node['order'].json.initial }}",
    );
  }
  expect(complete("{{ $node['order'].json.| }}")).toEqual([]);
});
