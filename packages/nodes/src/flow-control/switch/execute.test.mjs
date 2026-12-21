import { expect, test } from "bun:test";
import { WorkflowEngine } from "@workflow/engine";
import {
  definitions,
  outputPorts,
  ports,
  switchRules,
  validateNode,
} from "@workflow/node-definitions";
import { handlers } from "../../registry";
import { execute } from "./execute";

const config = definitions.switch.defaults;
const [paid, pending] = switchRules(config.rules);
function route(item, settings = {}) {
  return execute({
    inputs: [{ value: item }],
    config: { ...config, ...settings },
  });
}
test("first match follows configured order, all emits the original item on each match", () => {
  const item = { status: "paid", order: 42 };
  const rules = JSON.stringify([
    { ...pending, operator: "startsWith", value: "p" },
    paid,
  ]);
  expect(route(item, { rules })).toEqual({ case_pending: item });
  expect(route(item, { mode: "all", rules })).toEqual({
    case_pending: item,
    case_paid: item,
  });
  expect(route({ status: "other" })).toEqual({ fallback: { status: "other" } });
  expect(route({})).toEqual({ fallback: {} });
});
test("nested selectors, strict numeric, string and boolean comparisons", () => {
  for (const [operator, value, actual, matched] of [
    ["gte", "10", 10, true],
    ["lt", "0", -1, true],
    ["lte", "10", 11, false],
    ["gt", "1", "2", false],
    ["contains", "and", "standard", true],
    ["equals", "true", true, true],
    ["equals", "true", "true", false],
    ["notEquals", "false", true, true],
    ["equals", "null", null, true],
  ]) {
    const rules = JSON.stringify([{ ...paid, operator, value }]);
    const item = { body: { value: actual } };
    expect(
      route(item, {
        rules,
        valueMode: "expression",
        value: "{{ $json.body.value }}",
      }),
    ).toEqual({ [matched ? "case_paid" : "fallback"]: item });
  }
  expect(() =>
    route({}, { valueMode: "expression", value: "{{ $json.missing }}" }),
  ).toThrow();
});
test("rule identity and draft structure are separate from publishable settings", () => {
  const node = (rules) => ({
    id: "switch",
    kind: "switch",
    config: { ...config, rules: JSON.stringify(rules) },
  });
  for (const rules of [
    [],
    [paid, paid],
    [{ ...paid, id: "fallback" }],
    [{ ...paid, id: "__proto__" }],
    [{ ...paid, color: "url(x)" }],
    [{ ...paid, operator: "unknown" }],
    Array.from({ length: 9 }, (_, i) => ({ ...paid, id: `case_${i}` })),
  ]) {
    expect(() => validateNode(node(rules), true)).toThrow();
  }
  for (const rules of [
    [paid, { ...pending, label: " PAID " }],
    [{ ...paid, label: "fallback" }],
    [{ ...paid, operator: "gt" }],
    [{ ...paid, value: "{}" }],
  ]) {
    validateNode(node(rules), true);
    expect(() => validateNode(node(rules), false)).toThrow();
  }
  expect(ports("condition")).toEqual(["yes", "no"]);
  expect(
    outputPorts(
      "switch",
      node([{ ...paid, id: "case_x", label: "New" }]).config,
    ).map((p) => p.id),
  ).toEqual(["case_x", "fallback"]);
});

test("inactive branches resolve before merge and fallback runs only for no matches", async () => {
  const edge = (targetKey, sourcePort = "out") => ({
    targetKey,
    sourcePort,
    targetPort: "in",
  });
  const rules = JSON.stringify([
    paid,
    { ...pending, operator: "startsWith", value: "p" },
  ]);
  for (const [status, mode, expected] of [
    ["paid", "first", { a: true }],
    ["paid", "all", { a: true, b: true }],
    ["unknown", "all", { other: true }],
  ]) {
    const plan = new WorkflowEngine(
      [
        {
          nodeKey: "start",
          kind: "manual",
          config: { json: JSON.stringify({ status }) },
          outgoing: [edge("router")],
        },
        {
          nodeKey: "router",
          kind: "switch",
          config: { ...config, rules, mode },
          outgoing: [
            edge("a", "case_paid"),
            edge("b", "case_pending"),
            edge("other", "fallback"),
          ],
        },
        ...["a", "b", "other"].map((nodeKey) => ({
          nodeKey,
          kind: "set",
          config: { field: nodeKey, value: "true" },
          outgoing: [edge("join")],
        })),
        { nodeKey: "join", kind: "merge", config: {}, outgoing: [] },
      ],
      handlers,
    );
    const events = await Array.fromAsync(
      plan.execute("branch-test", null, { maxConcurrency: 3 }),
    );
    expect(
      events
        .filter((e) => e.status === "succeeded")
        .map((e) => e.nodeKey)
        .sort(),
    ).toEqual(["start", "router", ...Object.keys(expected), "join"].sort());
    expect(events.at(-1).runOutput).toEqual({
      join: { out: { status, ...expected } },
    });
  }
});
