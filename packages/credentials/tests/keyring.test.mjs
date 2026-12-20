import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { Keyring } from "../src/keyring";

const config = `current:${randomBytes(32).toString("hex")}`;
const row = {
  workspaceId: crypto.randomUUID(),
  id: crypto.randomUUID(),
  kind: "apiKey",
  revision: 1,
};
test("keys require unique identifiers and 32 byte hex values", () => {
  for (const invalid of [
    "",
    "bad",
    "v1:123",
    `${config},`,
    `${config},${config}`,
  ])
    expect(() => new Keyring(invalid)).toThrow(
      "Invalid credential key configuration",
    );
});
test("encrypted values are randomized and bound to their credential and revision", () => {
  const keys = new Keyring(config);
  const sealed = keys.seal(row, "fixture");
  expect(keys.seal(row, "fixture").ciphertext.equals(sealed.ciphertext)).toBe(
    false,
  );
  expect(keys.open({ ...row, ...sealed })).toBe("fixture");
  for (const change of [
    { workspaceId: crypto.randomUUID() },
    { id: crypto.randomUUID() },
    { kind: "bearer" },
    { revision: 2 },
    { keyId: "missing" },
  ])
    expect(() => keys.open({ ...row, ...sealed, ...change })).toThrow();
  for (const index of [0, 12, 28]) {
    const ciphertext = Buffer.from(sealed.ciphertext);
    ciphertext[index] ^= 1;
    expect(() => keys.open({ ...row, ...sealed, ciphertext })).toThrow();
  }
});
