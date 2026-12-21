import { expect, test } from "bun:test";
import {
  compileItemReference,
  ExpressionError,
  validateExpression,
} from "../src";

test("item references are local and follow own fields only", () => {
  expect(
    compileItemReference("{{ $item.lines[0]['unit cost'] }}")(
      { lines: [{ "unit cost": 4 }] },
      1,
    ),
  ).toBe(4);
  expect(compileItemReference("{{ $index }}")(null, 7)).toBe(7);
  expect(compileItemReference("{{ $item }}")(false, 0)).toBe(false);
  expect(compileItemReference("{{ $item.value }}")({}, 0)).toBeUndefined();
  expect(compileItemReference("{{ $item.toString }}")({}, 0)).toBeUndefined();
  for (const bad of [
    "{{ $item.constructor }}",
    "{{ $item.id() }}",
    "{{ $node['bad'].json }}",
    "{{ $index }}{{ $item }}",
    "{{ $item }} x {{ $json }}",
  ])
    expect(() => compileItemReference(bad)).toThrow(ExpressionError);
  expect(() => validateExpression("{{ $item.id }}")).toThrow(ExpressionError);
});
