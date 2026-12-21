import { expect, test } from "bun:test";
import { type JoinOptions, planJoin, splitOut } from "../src";

const options: JoinOptions = {
  mode: "inner",
  collision: "error",
  limit: 1000,
  leftKey: (row) =>
    row && typeof row === "object" && !Array.isArray(row) ? row.id : undefined,
  rightKey: (row) =>
    row && typeof row === "object" && !Array.isArray(row)
      ? row.owner
      : undefined,
};
const left = splitOut([{ id: 1 }, { id: 2 }]),
  right = splitOut([{ owner: 1 }, { owner: 3 }]);
const matched = { id: 1, owner: 1 };
test("Join modes emit deterministic rows with consecutive indexes", () => {
  for (const [mode, expected] of [
    ["inner", [matched]],
    ["left", [matched, { id: 2 }]],
    ["right", [matched, { owner: 3 }]],
    ["full", [matched, { id: 2 }, { owner: 3 }]],
    ["anti", [{ id: 2 }]],
  ] as const) {
    const plan = planJoin(left, right, { ...options, mode });
    expect(plan.counts).toEqual({
      pairs: 1,
      unmatchedLeft: 1,
      unmatchedRight: 1,
    });
    expect(plan.output()).toEqual(splitOut([...expected]));
  }
});
test("Typed keys stay distinct, empty and false keys match, null and absent keys never do", () => {
  const keys = [null, 1, "1", false, "", 0];
  const plan = planJoin(
    splitOut([...keys.map((id) => ({ id })), {}]),
    splitOut([...keys.map((owner) => ({ owner })), {}]),
    options,
  );
  expect(plan.counts).toEqual({
    pairs: 5,
    unmatchedLeft: 2,
    unmatchedRight: 2,
  });
  expect(plan.output()).toEqual(
    splitOut(keys.slice(1).map((id) => ({ id, owner: id }))),
  );
});
test("Many-to-many matches preserve left then right order and enforce both limits", () => {
  const a = splitOut([
      { id: 1, a: 1 },
      { id: 1, a: 2 },
    ]),
    b = splitOut([
      { owner: 1, b: 1 },
      { owner: 1, b: 2 },
    ]);
  const plan = planJoin(a, b, options);
  expect(plan.counts).toEqual({
    pairs: 4,
    unmatchedLeft: 0,
    unmatchedRight: 0,
  });
  expect(plan.output()).toEqual(
    splitOut([1, 2].flatMap((a) => [1, 2].map((b) => ({ ...matched, a, b })))),
  );
  expect(() => planJoin(a, b, { ...options, limit: 3 }).output()).toThrow(
    "output limit",
  );
  expect(() =>
    planJoin(
      a,
      splitOut([{ owner: 1, text: "🍏".repeat(40000) }]),
      options,
    ).output(),
  ).toThrow("256 KiB");
  const many = planJoin(
    splitOut(Array(1000).fill({ id: 1 })),
    splitOut(Array(1000).fill({ owner: 1 })),
    { ...options, mode: "anti" },
  );
  expect(many.counts.pairs).toBe(1000000);
  expect(many.output()).toEqual(splitOut([]));
});
test("Overlapping keys require a policy, and nested output preserves missing sides", () => {
  const a = splitOut([{ id: 1, x: 1 }]),
    b = splitOut([{ owner: 1, x: 2 }]);
  expect(() => planJoin(a, b, options).output()).toThrow("overlap");
  for (const collision of ["left", "right"] as const)
    expect(planJoin(a, b, { ...options, collision }).output()).toEqual(
      splitOut([{ ...matched, x: collision === "left" ? 1 : 2 }]),
    );
  expect(
    planJoin(left, b, {
      ...options,
      mode: "left",
      collision: "nested",
    }).output(),
  ).toEqual(
    splitOut([
      { left: { id: 1 }, right: { owner: 1, x: 2 } },
      { left: { id: 2 }, right: null },
    ]),
  );
  for (const bad of [null, 3, [], { id: {} }])
    expect(() => planJoin(splitOut([bad]), b, options)).toThrow();
});
