import type { MigrationInterface, QueryRunner } from "typeorm";

export class RunReruns1797490000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 ALTER TABLE workflow_runs ADD COLUMN rerun_of uuid,
 ADD COLUMN use_run_input boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT rerun_source FOREIGN KEY (rerun_of,version_id) REFERENCES workflow_runs(id,version_id),
 ADD CONSTRAINT rerun_input CHECK (rerun_of IS NULL OR (
   rerun_of <> id AND retry_of IS NULL AND use_run_input
 )),
 ADD CONSTRAINT valid_run_input CHECK (NOT use_run_input OR (input IS NOT NULL AND jsonb_typeof(input)='object'));
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(
      "ALTER TABLE workflow_runs DROP COLUMN rerun_of,DROP COLUMN use_run_input",
    );
  }
}
