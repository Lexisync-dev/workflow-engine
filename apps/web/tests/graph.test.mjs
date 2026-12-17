import { expect, test } from "bun:test";
import {
  canLink,
  chain,
  layout,
  step,
  wire,
} from "../features/workflow-library/utils/graph";

const nodes = ["A", "B", "C"].map((id, i) => step(id, id, layout(i)));
const edges = [wire("B", "C"), wire("C", "A")];

test("prompt order follows connections, independent of node order", () => {
  expect(chain(nodes, edges)?.map((n) => n.data.prompt)).toEqual([
    "B",
    "C",
    "A",
  ]);
  expect(chain([], [])).toEqual([]);
});
test("disconnected, branching and cyclic graphs cannot be serialized", () => {
  expect(chain(nodes, [])).toBeNull();
  expect(chain(nodes, [wire("A", "B"), wire("A", "C")])).toBeNull();
  expect(chain(nodes, [wire("A", "B"), wire("B", "A")])).toBeNull();
});
test("links reject cycles and occupied handles", () => {
  expect(canLink(edges, "A", "B")).toBe(false);
  expect(canLink(edges, "B", "D")).toBe(false);
  expect(canLink(edges, "D", "C")).toBe(false);
  expect(canLink([], "A", "A")).toBe(false);
  expect(canLink(edges, "A", "D")).toBe(true);
});
