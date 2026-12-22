import type { MigrationInterface, QueryRunner } from "typeorm";
export class Step1797590000000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(
      "ALTER TABLE workflow_runs ADD COLUMN step_pending boolean NOT NULL DEFAULT false",
    );
  }
  async down(r: QueryRunner) {
    await r.query(
      `DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_runs WHERE finished_at IS NULL AND step_pending) THEN RAISE EXCEPTION 'Drain stepping runs first'; END IF; END $$; ALTER TABLE workflow_runs DROP COLUMN step_pending`,
    );
  }
}
