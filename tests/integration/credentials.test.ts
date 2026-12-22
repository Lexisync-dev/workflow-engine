import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  CredentialVault,
  createCredentialResolver,
  VaultDisabled,
} from "@workflow/credentials";
import { CredentialEntity, LOCAL_WORKSPACE_ID } from "@workflow/database";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
const random = () => randomBytes(32).toString("hex");

async function leasedFixture(
  db: DataSource,
  workspace: string,
  credentialId: string,
) {
  const workflow = crypto.randomUUID(),
    version = crypto.randomUUID(),
    runId = crypto.randomUUID(),
    workerToken = crypto.randomUUID();
  await db.transaction(async (manager) => {
    await manager.query(
      "INSERT INTO workflows(id,name,description,workspace_id,\"createdAt\",\"updatedAt\") VALUES($1,'fixture','',$2,now(),now())",
      [workflow, workspace],
    );
    await manager.query(
      "INSERT INTO workflow_versions(id,workflow_id,version_no) VALUES($1,$2,1)",
      [version, workflow],
    );
    await manager.query(
      "INSERT INTO workflow_nodes(version_id,node_key,kind,config) VALUES($1,'action','fixture',$2)",
      [version, { credentialId }],
    );
    await manager.query(
      "UPDATE workflow_versions SET published_at=now() WHERE id=$1",
      [version],
    );
    await manager.query(
      "INSERT INTO workflow_runs(id,version_id,status,started_at,worker_token,lease_until) VALUES($1,$2,'running',now(),$3,now()+interval '1 minute')",
      [runId, version, workerToken],
    );
  });
  return {
    runId,
    workerToken,
    nodeKey: "action",
    nodeKind: "fixture",
    credentialKind: "bearer" as const,
  };
}

test("metadata-only credentials, scoped leased access, rotation and irreversible revocation", async () => {
  const original = process.env.WORKFLOW_CREDENTIAL_KEYS;
  const key = `old:${random()}`,
    next = `new:${random()}`,
    write = random(),
    read = random();
  process.env.WORKFLOW_CREDENTIAL_KEYS = key;
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: true, write, read });
    await app.listen(0, "127.0.0.1");
    const db = app.get(DataSource);
    const url = `${await app.getUrl()}/playground/credentials`;
    const secret = random(),
      replacement = random();
    const body = { kind: "bearer", name: "Fixture", secret };
    async function call(
      method: string,
      path: string,
      status: number,
      data?: unknown,
      token = write,
    ) {
      const response = await fetch(url + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(data),
      });
      const text = await response.text();
      expect(
        [secret, replacement, key, "ciphertext", "keyId"].some((x) =>
          text.includes(x),
        ),
      ).toBe(false);
      expect(response.status).toBe(status);
      return JSON.parse(text);
    }
    await call("POST", "", 403, body, read);
    await call("POST", "", 400, { ...body, workspaceId: LOCAL_WORKSPACE_ID });
    await call("POST", "", 400, { ...body, secret: "bad\nheader" });
    const created = await call("POST", "", 201, body);
    expect(await call("GET", "", 200, undefined, read)).toEqual({
      enabled: true,
      credentials: [created],
    });
    const id = created.id;
    const disabled = new CredentialVault(db, LOCAL_WORKSPACE_ID, "");
    expect((await disabled.list()).enabled).toBe(false);
    await expect(disabled.create(body)).rejects.toBeInstanceOf(VaultDisabled);
    const row = await db
      .getRepository(CredentialEntity)
      .findOneByOrFail({ id });
    expect(row.ciphertext).toBeUndefined();
    const [stored] = await db.query(
      "SELECT ciphertext FROM credentials WHERE id=$1",
      [id],
    );
    expect(stored.ciphertext.includes(secret)).toBe(false);
    const node = await leasedFixture(db, LOCAL_WORKSPACE_ID, id);
    expect(await call("GET", "/usage", 200, undefined, read)).toEqual([]);
    const [other] = await db.query(
      "INSERT INTO workspaces(name) VALUES('other') RETURNING id",
    );
    const foreign = await leasedFixture(db, other.id, id);
    const resolve = createCredentialResolver(db, key);
    let matched = false;
    await resolve(node, async (value) => {
      matched = value === secret;
    });
    expect(matched).toBe(true);
    let invoked = false;
    for (const invalid of [
      foreign,
      { ...node, workerToken: crypto.randomUUID() },
      { ...node, nodeKind: "other" },
      { ...node, credentialKind: "apiKey" as const },
    ]) {
      await expect(
        resolve(invalid, async () => {
          invoked = true;
        }),
      ).rejects.toThrow("Credential operation failed");
    }
    expect(invoked).toBe(false);
    await expect(
      resolve(node, async (value) => {
        throw new Error(value);
      }),
    ).rejects.toThrow(/^Credential operation failed$/);
    const path = `/${id}`;
    expect(
      (await call("PUT", path, 200, { revision: 1, secret: replacement }))
        .revision,
    ).toBe(2);
    await call("PUT", path, 409, { revision: 1, secret });
    const vault = new CredentialVault(db, LOCAL_WORKSPACE_ID, `${next},${key}`);
    expect(await vault.rewrap()).toBe(1);
    expect(await vault.rewrap()).toBe(0);
    await expect(resolve(node, async () => {})).rejects.toThrow();
    const rotated = createCredentialResolver(db, next);
    matched = false;
    await rotated(node, async (value) => {
      matched = value === replacement;
    });
    expect(matched).toBe(true);
    await db.query(
      "UPDATE workflow_runs SET lease_until=now()-interval '1 second' WHERE id=$1",
      [node.runId],
    );
    await expect(rotated(node, async () => {})).rejects.toThrow();
    await db.query(
      "UPDATE workflow_runs SET lease_until=now()+interval '1 minute' WHERE id=$1",
      [node.runId],
    );
    await call("POST", `${path}/revoke`, 409, { revision: 1 });
    expect(
      (await call("POST", `${path}/revoke`, 200, { revision: 2 })).revokedAt,
    ).toBeTruthy();
    await expect(rotated(node, async () => {})).rejects.toThrow();
    await call("PUT", path, 409, { revision: 3, secret });
    expect(
      await db.query("SELECT ciphertext,key_id FROM credentials WHERE id=$1", [
        id,
      ]),
    ).toEqual([{ ciphertext: null, key_id: null }]);
  } finally {
    if (original === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = original;
    await app.close();
  }
}, 15000);
