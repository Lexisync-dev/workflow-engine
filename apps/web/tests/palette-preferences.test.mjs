import { expect, test } from "bun:test";
import { example, tile } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { createPalettePreferences } from "../features/workflow-builder/stores/palette-preferences";

test("palette persists only known, unique kinds and the last three distinct additions", () => {
  let value = JSON.stringify({
    favorites: ["manual", "manual", "old", "constructor", null],
    recent: "wrong",
  });
  const storage = () => ({
    getItem: () => value,
    setItem: (_, next) => {
      value = next;
    },
  });
  const { toggle, record } = createPalettePreferences(storage).getState();
  toggle("set");
  toggle("manual");
  for (const kind of ["set", "filter", "sort", "math", "filter"]) record(kind);
  const expected = { favorites: ["set"], recent: ["filter", "math", "sort"] };
  expect(JSON.parse(value)).toEqual(expected);
  const reloaded = createPalettePreferences(storage);
  reloaded.getState().load();
  expect(reloaded.getState()).toMatchObject(expected);
});

test("palette works in memory with malformed preferences or blocked storage", () => {
  for (const storage of [
    () => {
      throw Error("disabled");
    },
    () => ({
      getItem: () => "{",
      setItem: () => {
        throw Error("full");
      },
    }),
  ]) {
    const preferences = createPalettePreferences(storage);
    preferences.getState().toggle("math");
    preferences.getState().record("text");
    expect(preferences.getState()).toMatchObject({
      favorites: ["math"],
      recent: ["text"],
    });
  }
});

test("only completed node additions and edge insertions update recents", () => {
  const draft = example();
  const calls = [];
  const { actions } = createBuilderStore(draft, "results", (kind) =>
    calls.push(kind),
  ).getState();
  actions.addNode(tile("manual", "second", 0, 0));
  expect(actions.insertOnEdge("missing", "math", "out")).toBe(false);
  expect(calls).toEqual([]);
  actions.addNode(tile("math", "new", 0, 0));
  expect(actions.insertOnEdge(draft.edges[2].id, "condition", "yes")).toBe(
    true,
  );
  actions.undo();
  actions.redo();
  expect(calls).toEqual(["math", "condition"]);
});
