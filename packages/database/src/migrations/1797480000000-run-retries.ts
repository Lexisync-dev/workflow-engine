import type { MigrationInterface, QueryRunner } from "typeorm";

export class RunRetries1797480000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 ALTER TABLE workflow_runs
 ADD COLUMN retry_of uuid,
 ADD COLUMN retry_node text,
 ADD CONSTRAINT retry_pair CHECK ((retry_of IS NULL) = (retry_node IS NULL) AND retry_of <> id),
 ADD FOREIGN KEY (retry_of,version_id) REFERENCES workflow_runs(id,version_id),
 ADD FOREIGN KEY (version_id,retry_node) REFERENCES workflow_nodes(version_id,node_key);
 CREATE UNIQUE INDEX one_active_retry ON workflow_runs(retry_of)
 WHERE retry_of IS NOT NULL AND status IN ('queued','running');

 CREATE TABLE reused_node_outputs (
 run_id uuid NOT NULL,
 version_id uuid NOT NULL,
 node_key text NOT NULL,
 source_run_id uuid NOT NULL CHECK(source_run_id <> run_id),
 attempt integer NOT NULL,
 PRIMARY KEY (run_id,node_key),
 FOREIGN KEY (run_id,version_id) REFERENCES workflow_runs(id,version_id) ON DELETE CASCADE,
 FOREIGN KEY (source_run_id,version_id) REFERENCES workflow_runs(id,version_id),
 FOREIGN KEY (source_run_id,node_key,attempt) REFERENCES node_attempts(run_id,node_key,attempt)
 );
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`DROP TABLE reused_node_outputs;
 ALTER TABLE workflow_runs DROP COLUMN retry_node, DROP COLUMN retry_of;`);
  }
}
