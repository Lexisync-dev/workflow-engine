import { expect, test } from "bun:test";
import { compareNodes, differences } from "../features/executions/compare";

test("compares nested outputs independent of field order", () => {
  expect(differences({ x: 1, y: 2 }, { y: 2, x: 1 })).toEqual([]);
  expect(differences([null], [false])).toEqual(['$["0"]']);
  expect(differences([], {})).toEqual(["$"]);
});
test("detects routing across versions by stable node id", () => {
  const n = {
    id: "start",
    kind: "manual",
    label: "Start",
    inputs: [],
    attempts: [],
    reusedFrom: null,
  };
  expect(
    compareNodes([n], [{ ...n, id: "other" }]).map((r) => r.route),
  ).toEqual([true, true]);
});
