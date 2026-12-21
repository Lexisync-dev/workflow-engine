import type { MigrationInterface, QueryRunner } from "typeorm";
export class ErrorHandlers1797560000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 CREATE TABLE workflow_error_handlers(
 workflow_id text PRIMARY KEY REFERENCES workflows(id),
 source_workflow_id text NOT NULL UNIQUE REFERENCES workflows(id),
 active_version_id uuid NOT NULL,
 published boolean NOT NULL DEFAULT true CHECK(published),
 CHECK(workflow_id<>source_workflow_id),
 FOREIGN KEY(active_version_id,workflow_id,published) REFERENCES workflow_versions(id,workflow_id,published)
 );
 ALTER TABLE workflow_runs ADD COLUMN error_of uuid UNIQUE REFERENCES workflow_runs(id), ADD CHECK(error_of<>id);
 CREATE INDEX pending_error_runs ON workflow_runs(queued_at,id) WHERE error_of IS NOT NULL AND status='queued';
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(
      `DROP TABLE workflow_error_handlers;ALTER TABLE workflow_runs DROP COLUMN error_of;`,
    );
  }
}
