import { randomUUID } from "node:crypto";
import {
  CreateCredentialSchema,
  type CredentialList,
  type CredentialMetadata,
  ReplaceCredentialSchema,
  RevokeCredentialSchema,
} from "@workflow/contracts";
import { CredentialEntity } from "@workflow/database";
import { type DataSource, IsNull } from "typeorm";
import { Keyring } from "./keyring";

export class InvalidCredential extends Error {}
export class CredentialConflict extends Error {}
export class VaultDisabled extends Error {}

function metadata({
  id,
  name,
  kind,
  revision,
  createdAt,
  updatedAt,
  revokedAt,
}: CredentialEntity): CredentialMetadata {
  return {
    id,
    name,
    kind,
    revision,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    revokedAt: revokedAt?.toISOString() ?? null,
  };
}

export class CredentialVault {
  readonly #keys?: Keyring;
  constructor(
    private readonly db: DataSource,
    private readonly workspaceId: string,
    config = process.env.WORKFLOW_CREDENTIAL_KEYS,
  ) {
    if (config) this.#keys = new Keyring(config);
  }
  private keys() {
    if (!this.#keys) throw new VaultDisabled();
    return this.#keys;
  }
  async list(): Promise<CredentialList> {
    const rows = await this.db.getRepository(CredentialEntity).find({
      where: { workspaceId: this.workspaceId },
      order: { createdAt: "DESC", id: "ASC" },
    });
    return { enabled: Boolean(this.#keys), credentials: rows.map(metadata) };
  }
  async create(body: unknown) {
    const result = CreateCredentialSchema.safeParse(body);
    if (!result.success) throw new InvalidCredential();
    const { name, kind, secret } = result.data;
    const row = {
      id: randomUUID(),
      workspaceId: this.workspaceId,
      name,
      kind,
      revision: 1,
    };
    const repo = this.db.getRepository(CredentialEntity);
    await repo.insert({ ...row, ...this.keys().seal(row, secret) });
    return metadata(
      await repo.findOneByOrFail({ id: row.id, workspaceId: this.workspaceId }),
    );
  }
  async replace(id: string, body: unknown) {
    const result = ReplaceCredentialSchema.safeParse(body);
    if (!result.success) throw new InvalidCredential();
    return this.change(id, result.data.revision, result.data.secret);
  }
  async revoke(id: string, body: unknown) {
    const result = RevokeCredentialSchema.safeParse(body);
    if (!result.success) throw new InvalidCredential();
    return this.change(id, result.data.revision, null);
  }
  private change(id: string, revision: number, secret: string | null) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(CredentialEntity);
      const where = { id, workspaceId: this.workspaceId };
      const row = await repo.findOne({
        where: { ...where, revision, revokedAt: IsNull() },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) throw new CredentialConflict();
      row.revision++;
      const changes =
        secret === null
          ? { revokedAt: new Date(), keyId: null, ciphertext: null }
          : this.keys().seal(row, secret);
      await repo.update(where, { ...changes, revision: row.revision });
      return metadata(await repo.findOneByOrFail(where));
    });
  }

  // Re-encryption is atomic per workspace and does not change the user's secret revision.
  async rewrap() {
    const keys = this.keys();
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(CredentialEntity);
      const rows = await repo
        .createQueryBuilder("c")
        .addSelect(["c.keyId", "c.ciphertext"])
        .where({ workspaceId: this.workspaceId, revokedAt: IsNull() })
        .orderBy("c.id")
        .setLock("pessimistic_write")
        .getMany();
      let changed = 0;
      for (const row of rows) {
        const secret = keys.open(row);
        if (row.keyId === keys.active) continue;
        await repo.update(
          { id: row.id, workspaceId: this.workspaceId },
          keys.seal(row, secret),
        );
        changed++;
      }
      return changed;
    });
  }
}
