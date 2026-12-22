import type { MigrationInterface, QueryRunner } from "typeorm";
export class RunBreakpoints1797580000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(
      "ALTER TABLE workflow_runs ADD COLUMN breakpoints text[] NOT NULL DEFAULT '{}'",
    );
  }
  async down(runner: QueryRunner) {
    await runner.query(
      `DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_runs WHERE finished_at IS NULL AND cardinality(breakpoints)>0) THEN RAISE EXCEPTION 'Drain debug runs before downgrade'; END IF; END $$; ALTER TABLE workflow_runs DROP COLUMN breakpoints`,
    );
  }
}
