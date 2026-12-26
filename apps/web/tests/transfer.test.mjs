import { expect, test } from "bun:test";
import {
  example,
  tile,
  toDraft,
} from "../features/workflow-builder/model/graph";
import { parseTransfer, portable, remap } from "../features/workflows/transfer";

test("portable graphs keep wiring without workspace IDs or credentials", () => {
  const draft = toDraft(example());
  expect(parseTransfer(JSON.stringify(portable(draft))).draft).toEqual(draft);
  const node = tile("webhook", "hook", 0, 0);
  node.data.config.credentialId = "private-id";
  const file = JSON.stringify(
    portable({
      ...toDraft({ name: "Test", nodes: [node], edges: [] }),
      id: "private-id",
    }),
  );
  expect(file).not.toContain("private-id");
  const parsed = parseTransfer(file);
  expect(() => remap(parsed, new Map())).toThrow();
  expect(
    remap(parsed, new Map([["hook", "new"]])).nodes[0].config.credentialId,
  ).toBe("new");
  expect(() => parseTransfer(file.replace("@choose", "foreign"))).toThrow();
  expect(() => parseTransfer(file.replace("v1", "v2"))).toThrow();
});
