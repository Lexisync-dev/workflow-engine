import type { MigrationInterface, QueryRunner } from "typeorm";

export class Credentials1797510000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 CREATE TABLE credentials (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
 kind text NOT NULL CHECK (kind IN ('apiKey','bearer')),
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 key_id text,
 ciphertext bytea,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 CHECK ((revoked_at IS NULL AND key_id IS NOT NULL AND ciphertext IS NOT NULL AND octet_length(ciphertext) BETWEEN 29 AND 4124)
 OR (revoked_at IS NOT NULL AND key_id IS NULL AND ciphertext IS NULL))
 );
 CREATE INDEX workspace_credentials ON credentials(workspace_id,created_at);
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query("DROP TABLE credentials");
  }
}
