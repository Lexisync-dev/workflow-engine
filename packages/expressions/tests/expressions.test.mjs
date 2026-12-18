import { expect, test } from "bun:test";
import {
  ExpressionError,
  evaluateExpression,
  expressionSuggestions,
  validateExpression,
} from "../src";

const context = {
  json: {
    items: [{ "unit price": 12 }],
    active: false,
    total: 0,
    deleted: null,
    comment: "{{ $execution.id }}",
  },
  execution: { id: "run-1" },
  node: (id) => (id === "order" ? { name: "Ada" } : undefined),
};
const evaluate = (source) => evaluateExpression(source, context);
test("preserves JSON types, array indexes, quoted fields and falsy values", () => {
  expect(evaluate('{{ $json.items[0]["unit price"] }}')).toBe(12);
  expect(evaluate("{{ $json.active }}")).toBe(false);
  expect(evaluate("{{ $json.deleted }}")).toBeNull();
  expect(evaluate("{{ $json.items }}")).toEqual(context.json.items);
  expect(evaluate("{{ $json.comment }}")).toBe("{{ $execution.id }}");
  expect(
    evaluate(
      "{{ $node['order'].json.name }} / {{ $execution.id }} / {{ $json.total }}",
    ),
  ).toBe("Ada / run-1 / 0");
});
test("only accepts bounded paths, never calls code or evaluates nested input", () => {
  for (const source of [
    "",
    "{{",
    "}}",
    "{{ $json.items.map() }}",
    "{{ globalThis }}",
    "{{ $json.__proto__ }}",
    "{{ $json['constructor'] }}",
    "{{ $json.prototype }}",
    "{{ $json.total + 1 }}",
    "{{ $json[-1] }}",
    "{{ $json }}".repeat(33),
    `{{ $json${".x".repeat(33)} }}`,
    "x".repeat(4097),
  ])
    expect(() => validateExpression(source)).toThrow(ExpressionError);
});
test("rejects missing data, inherited properties, accessors and ambiguous interpolation", () => {
  for (const source of [
    "{{ $json.toString }}",
    "{{ $json.items[2] }}",
    "{{ $node['other'].json }}",
    "items {{ $json.items }}",
    "{{ $json.deleted.value }}",
  ])
    expect(() => evaluate(source)).toThrow(ExpressionError);
  let called = false;
  const json = {
    get value() {
      called = true;
      return 5;
    },
  };
  expect(() =>
    evaluateExpression("{{ $json.value }}", { ...context, json }),
  ).toThrow(ExpressionError);
  expect(called).toBe(false);
});
test("suggestions use stable node IDs and validate against connected ancestors", () => {
  const suggestions = expressionSuggestions([
    { id: "order", label: "Original order" },
  ]);
  for (const { value } of suggestions) validateExpression(value, ["order"]);
  expect(evaluate(suggestions[2].value)).toEqual({ name: "Ada" });
  expect(() => validateExpression(suggestions[2].value, [])).toThrow(
    ExpressionError,
  );
});
