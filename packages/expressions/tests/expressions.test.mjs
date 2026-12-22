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

test("quoted path keys can contain delimiters without changing adjacent references", () => {
  const input = { ...context, json: { "a}}b": 12, "{{": false, "it's }}": 3 } };
  expect(evaluateExpression('{{ $json["a}}b"] }}', input)).toBe(12);
  expect(
    evaluateExpression(
      "before {{ $json['a}}b'] }}{{ $json['{{'] }} after",
      input,
    ),
  ).toBe("before 12false after");
  expect(evaluateExpression(`{{ $json["it's }}"] }}`, input)).toBe(3);
  for (const source of [
    '{{ $json["a}}b] }}',
    "{{ $json['}}'] ",
    '{{ $json["a}}b"] }} }}',
    '{{ $json["a}}b"].constructor }}',
  ]) {
    expect(() => validateExpression(source)).toThrow(ExpressionError);
  }
});
test("bounded functions accept a single path and preserve source checks", () => {
  const ctx = {
    json: { title: "  hello ", list: [1, 2] },
    execution: { id: "abc" },
  };
  expect(evaluateExpression("{{ trim($json.title) }}", ctx)).toBe("hello");
  expect(evaluateExpression("{{ upper($execution.id) }}", ctx)).toBe("ABC");
  expect(evaluateExpression("{{ length($json.list) }}", ctx)).toBe(2);
  for (const exp of [
    "unknown($json)",
    "trim(trim($json.title))",
    "lower($json.list)",
  ])
    expect(() => evaluateExpression(`{{ ${exp} }}`, ctx)).toThrow();
  expect(() =>
    validateExpression("{{ lower($node['other'].json.name) }}", []),
  ).toThrow();
});
