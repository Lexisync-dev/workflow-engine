import type { MigrationInterface, QueryRunner } from "typeorm";

export class InitialWorkflows1797434000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`CREATE TABLE workflows (
      id text PRIMARY KEY, name text NOT NULL, description text NOT NULL,
      steps jsonb NOT NULL CHECK (jsonb_typeof(steps) = 'array'),
      "createdAt" timestamptz NOT NULL, "updatedAt" timestamptz NOT NULL
    )`);
    await runner.query(
      'CREATE INDEX workflows_updated_idx ON workflows ("updatedAt" DESC, id DESC)',
    );
  }
  async down(runner: QueryRunner) {
    await runner.query("DROP TABLE workflows");
  }
}
