import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

test("manual trigger parses JSON without changing its input", async () => {
  const config = { json: '{"total":240}' };
  expect(await handlers.manual({ config })).toEqual({ out: { total: 240 } });
  expect(config.json).toBe('{"total":240}');
});
test("published triggers require an object while drafts may be incomplete", () => {
  const node = { kind: "manual", id: "start", config: { json: "[" } };
  validateNode(node, true);
  expect(() => validateNode(node, false)).toThrow("JSON object");
});
test("every definition has a handler, valid draft defaults and matching form fields", () => {
  expect(Object.keys(handlers).sort()).toEqual(Object.keys(definitions).sort());
  for (const [kind, d] of Object.entries(definitions)) {
    expect(d.type).toBe(kind);
    expect(d.properties.map((p) => p.key).sort()).toEqual(
      Object.keys(d.defaults).sort(),
    );
    validateNode(
      { kind, id: "example", config: d.defaults },
      kind === "httpRequest" || kind === "webhook" || kind === "errorTrigger",
    );
  }
  for (const kind of [
    ...Object.keys(previewHandlers),
    ...retryableKinds,
    ...replayableKinds,
  ])
    expect(Object.hasOwn(handlers, kind)).toBe(true);
});
