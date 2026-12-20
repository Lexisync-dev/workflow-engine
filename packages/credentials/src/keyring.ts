import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { CredentialEntity } from "@workflow/database";

type Binding = Pick<
  CredentialEntity,
  "id" | "workspaceId" | "revision" | "kind"
>;
function context(row: Binding, keyId: string) {
  return Buffer.from(
    JSON.stringify([
      "workflow.credentials.v1",
      row.workspaceId,
      row.id,
      row.kind,
      row.revision,
      keyId,
    ]),
  );
}

export class Keyring {
  #keys = new Map<string, Buffer>();
  readonly active: string;
  constructor(config: string) {
    for (const pair of config.split(",")) {
      const match = /^([A-Za-z0-9_-]{1,32}):([\da-fA-F]{64})$/.exec(pair);
      if (!match || this.#keys.has(match[1]))
        throw new Error("Invalid credential key configuration");
      this.#keys.set(match[1], Buffer.from(match[2], "hex"));
    }
    const active = this.#keys.keys().next().value;
    if (!active) throw new Error("Missing credential key");
    this.active = active;
  }
  seal(row: Binding, secret: string) {
    const key = this.#keys.get(this.active);
    if (!key) throw new Error("Missing credential key");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(context(row, this.active));
    const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    return {
      keyId: this.active,
      ciphertext: Buffer.concat([iv, cipher.getAuthTag(), data]),
    };
  }
  open(row: Binding & Pick<CredentialEntity, "keyId" | "ciphertext">) {
    const { keyId, ciphertext } = row;
    const key = keyId && this.#keys.get(keyId);
    if (!key || !ciphertext || ciphertext.length < 29)
      throw new Error("Credential unavailable");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      ciphertext.subarray(0, 12),
    );
    decipher.setAAD(context(row, keyId));
    decipher.setAuthTag(ciphertext.subarray(12, 28));
    return Buffer.concat([
      decipher.update(ciphertext.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
  }
}
