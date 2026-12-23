import type { MigrationInterface, QueryRunner } from "typeorm";
export class Debug1797610000000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query("ALTER TABLE workflow_runs ADD COLUMN debug_policy jsonb");
  }
  async down(r: QueryRunner) {
    await r.query(
      `DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_runs WHERE finished_at IS NULL AND debug_policy IS NOT NULL) THEN RAISE EXCEPTION 'Drain debug runs first'; END IF; END $$; ALTER TABLE workflow_runs DROP COLUMN debug_policy`,
    );
  }
}
