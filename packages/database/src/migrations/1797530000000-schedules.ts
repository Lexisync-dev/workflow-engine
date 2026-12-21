import type { MigrationInterface, QueryRunner } from "typeorm";
export class Schedules1797530000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 CREATE TABLE workflow_schedules (
 workflow_id text PRIMARY KEY REFERENCES workflows(id),
 active_version_id uuid,
 published boolean NOT NULL DEFAULT true CHECK (published),
 next_at timestamptz,
 CHECK ((active_version_id IS NULL) = (next_at IS NULL)),
 FOREIGN KEY (active_version_id,workflow_id,published) REFERENCES workflow_versions(id,workflow_id,published)
 );
 CREATE INDEX due_schedules ON workflow_schedules(next_at) WHERE next_at IS NOT NULL;
 CREATE TABLE workflow_schedule_occurrences (
 workflow_id text NOT NULL REFERENCES workflow_schedules(workflow_id),
 scheduled_at timestamptz NOT NULL,
 run_id uuid NOT NULL UNIQUE REFERENCES workflow_runs(id),
 dispatched_at timestamptz,
 PRIMARY KEY(workflow_id,scheduled_at)
 );
 CREATE INDEX pending_occurrences ON workflow_schedule_occurrences(scheduled_at) WHERE dispatched_at IS NULL;
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(
      "DROP TABLE workflow_schedule_occurrences, workflow_schedules",
    );
  }
}
