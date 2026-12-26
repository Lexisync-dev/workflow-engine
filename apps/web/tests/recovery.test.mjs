import { expect, test } from "bun:test";
import { recoveryKey } from "../features/workflow-builder/hooks/useDraftRecovery";
import { example } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

test("tab recovery is isolated by starter, saved workflow and revision", () => {
  const keys = [
    recoveryKey("new"),
    recoveryKey("local"),
    recoveryKey("local", { id: "a", revision: 1 }),
    recoveryKey("local", { id: "a", revision: 2 }),
    recoveryKey("local", { id: "b", revision: 1 }),
  ];
  expect(new Set(keys).size).toBe(keys.length);
});
test("recovered changes are unsaved and reversible", () => {
  const initial = example();
  const store = createBuilderStore(initial);
  store.getState().actions.recover({ ...initial, name: "Recovered" });
  expect(store.getState()).toMatchObject({
    dirty: true,
    name: "Recovered",
    matchesCanvas: false,
  });
  store.getState().actions.undo();
  expect(store.getState()).toMatchObject({ dirty: false, name: initial.name });
});
