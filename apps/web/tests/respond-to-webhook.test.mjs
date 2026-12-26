import { expect, test } from "bun:test";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

test("a single terminal webhook response accepts expression mapping and requires a webhook", () => {
  const hook = tile("webhook", "start", 0, 0);
  hook.data.config.credentialId = crypto.randomUUID();
  const reply = tile("respondToWebhook", "reply", 300, 0);
  reply.data.config.valueMode = "expression";
  reply.data.config.value = "{{ $json.body }}";
  const edges = [wire("start", "reply")];
  expect(validateCanvas([hook, reply], edges).valid).toBe(true);
  expect(
    validateCanvas([tile("manual", "start", 0, 0), reply], edges).valid,
  ).toBe(false);
  expect(
    validateCanvas(
      [hook, reply, tile("respondToWebhook", "other", 300, 140)],
      [...edges, wire("start", "other")],
    ).valid,
  ).toBe(false);
  expect(
    validateCanvas(
      [hook, reply, tile("output", "end", 600, 0)],
      [...edges, wire("reply", "end")],
    ).canSave,
  ).toBe(false);
});
