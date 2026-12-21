import type { MigrationInterface, QueryRunner } from "typeorm";

export class DurableWait1797550000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    // PostgreSQL cannot use the new enum literal until this transaction commits.
    await runner.query(`
 ALTER TYPE run_status ADD VALUE IF NOT EXISTS 'waiting';
 ALTER TABLE workflow_runs
 ADD COLUMN resume_at timestamptz,
 ADD COLUMN wait_node text,
 ADD FOREIGN KEY (version_id,wait_node) REFERENCES workflow_nodes(version_id,node_key),
 ADD CONSTRAINT wait_deadline CHECK ((status::text='waiting')=(resume_at IS NOT NULL)),
 ADD CONSTRAINT wait_checkpoint CHECK ((resume_at IS NULL OR wait_node IS NOT NULL) AND
 (wait_node IS NULL OR status::text IN ('waiting','running')));
 ALTER TABLE node_attempts ADD CONSTRAINT no_wait_attempt CHECK(status::text <> 'waiting');
 CREATE INDEX due_waits ON workflow_runs(resume_at,id) WHERE resume_at IS NOT NULL;
 DROP INDEX one_active_retry;
 CREATE UNIQUE INDEX one_active_retry ON workflow_runs(retry_of) WHERE retry_of IS NOT NULL AND finished_at IS NULL;
 `);
  }
  async down(runner: QueryRunner) {
    // Leave the enum label intact to preserve historical transition rows.
    await runner.query(`
 DO $$ BEGIN IF EXISTS (SELECT 1 FROM workflow_runs WHERE wait_node IS NOT NULL) THEN
 RAISE EXCEPTION 'Drain waiting and resumed workflows before downgrading'; END IF; END $$;
 DROP INDEX one_active_retry;
 CREATE UNIQUE INDEX one_active_retry ON workflow_runs(retry_of) WHERE retry_of IS NOT NULL AND status IN ('queued','running');
 ALTER TABLE node_attempts DROP CONSTRAINT no_wait_attempt;
 ALTER TABLE workflow_runs DROP COLUMN wait_node,DROP COLUMN resume_at;
 `);
  }
}
