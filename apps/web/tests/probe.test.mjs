import { expect, test } from "bun:test";
import { probeDraft } from "../features/credentials/probe";

test("connection checks only use bound GET targets", () => {
  const row = { id: "test", kind: "bearer", name: "Test" };
  const target = {
    method: "GET",
    url: "https://example.org",
    credentialId: "test",
    kind: "bearer",
  };
  expect(probeDraft(row, target).nodes[1].config.credentialId).toBe("test");
  for (const patch of [
    { method: "POST" },
    { credentialId: "other" },
    { kind: "apiKey" },
  ])
    expect(() => probeDraft(row, { ...target, ...patch })).toThrow();
});
