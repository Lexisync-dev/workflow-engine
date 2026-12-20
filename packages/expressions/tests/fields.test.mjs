import { expect, test } from "bun:test";
import { completeFields, evaluateExpression } from "../src";

const context = {
  json: {
    customer: { name: "Ada", active: false },
    items: [{ "unit price": 17 }],
    empty: null,
    "a}}b": { "it's here": 4 },
    'say "hi"': true,
  },
  execution: { id: "sample" },
  node: (id) => (id === "order" ? { price: 33, paid: false } : undefined),
};
function options(source, ctx = context, allowed = ["order"]) {
  const caret = source.indexOf("|");
  return completeFields(source.replace("|", ""), caret, ctx, allowed);
}

test("completes only the active path, preserving neighboring references and types", () => {
  const value =
    '{{ $json["a}}b"] }} · {{ $json.customer.N|a }} · {{ $execution.id }}';
  const [field] = options(value);
  expect(field).toMatchObject({
    type: "string",
    key: "name",
    insert: ".name",
    close: false,
  });
  expect(value.replace("|", "").slice(field.start, field.end)).toBe(".Na");
  expect(options("{{ $json.items[|] }}")[0]).toMatchObject({
    key: "0",
    insert: "[0]",
    type: "object",
  });
  expect(options("{{ $json.items[0].u| }}")[0].insert).toBe('["unit price"]');
  expect(options("{{ $json.| }}").find((f) => f.key === "empty").type).toBe(
    "null",
  );
  expect(options("{{ $json.customer.|").map((f) => f.key)).toEqual([
    "name",
    "active",
  ]);
});
test("quoted suggestions follow the supported path grammar", () => {
  for (const source of [
    "{{ $json.s| }}",
    '{{ $json["a}}b"].| }}',
    '{{ $json.items[0]["un|it"] }}',
  ]) {
    const [item] = options(source);
    const value = source.replace("|", "");
    const result =
      value.slice(0, item.start) + item.insert + value.slice(item.end);
    expect(() => evaluateExpression(result, context)).not.toThrow();
  }
  expect(options("{{ $json['a}}b'].| }}")[0].key).toBe("it's here");
});
test("node fields require connected ancestors and captured output", () => {
  expect(options("{{ $node['order'].json.p| }}").map((f) => f.key)).toEqual([
    "price",
    "paid",
  ]);
  expect(options('{{ $node["order"].json| }}')[0].type).toBe("number");
  const node = () => {
    throw new Error("unrelated node should not be read");
  };
  expect(options("{{ $node['other'].json.| }}", { ...context, node })).toEqual(
    [],
  );
  expect(
    options("{{ $node['order'].json.| }}", {
      ...context,
      node: () => undefined,
    }),
  ).toEqual([]);
});
test("unsupported, inherited, reserved and accessor fields never enter suggestions", () => {
  const json = Object.create({ inherited: true });
  Object.assign(json, {
    normal: 1,
    prototype: 2,
    constructor: 3,
    "": 1,
    "a\\b": 4,
    "a'\"": true,
  });
  Object.defineProperty(json, "getter", {
    enumerable: true,
    get() {
      throw new Error("must not read");
    },
  });
  const fields = options("{{ $json.| }}", { ...context, json });
  expect(fields.map((f) => f.key)).toEqual(["normal"]);
  expect(fields[0]).not.toHaveProperty("value");
  for (const source of [
    "$json.|",
    "{{ $json }} .|",
    "{{ $json.empty.| }}",
    "{{ $json.items.map().| }}",
    "{{ $json.customer.constructor.| }}",
    "{{ $execution.id.| }}",
  ])
    expect(options(source)).toEqual([]);
});
test("large objects are bounded after filtering and expressions respect the source limit", () => {
  const ctx = {
    ...context,
    json: Object.fromEntries(
      Array.from({ length: 100 }, (_, i) => [`field${i}`, i]),
    ),
  };
  expect(options("{{ $json.| }}", ctx)).toHaveLength(40);
  expect(options("{{ $json.field99| }}", ctx)[0].key).toBe("field99");
  expect(options(`${"a".repeat(4086)}{{ $json.|`, ctx)).toEqual([]);
});
