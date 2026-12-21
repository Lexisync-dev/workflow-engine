import type { MigrationInterface, QueryRunner } from "typeorm";
export class Webhooks1797520000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
 ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer','webhook'));
 ALTER TABLE workflow_versions ADD CONSTRAINT webhook_version_owner UNIQUE(id,workflow_id,published);
 CREATE TABLE workflow_triggers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workflow_id text NOT NULL UNIQUE REFERENCES workflows(id),
 active_version_id uuid,
 published boolean NOT NULL DEFAULT true CHECK(published),
 FOREIGN KEY(active_version_id,workflow_id,published) REFERENCES workflow_versions(id,workflow_id,published),
 listener_id uuid UNIQUE,
 listener_revision integer,
 expires_at timestamptz,
 sample jsonb,
 CHECK ((listener_id IS NULL AND listener_revision IS NULL AND expires_at IS NULL AND sample IS NULL)
 OR (listener_id IS NOT NULL AND listener_revision IS NOT NULL AND expires_at IS NOT NULL))
 );
 CREATE TABLE workflow_trigger_events (
 trigger_id uuid NOT NULL REFERENCES workflow_triggers(id),
 event_id text NOT NULL CHECK(length(event_id) BETWEEN 1 AND 128),
 run_id uuid NOT NULL UNIQUE REFERENCES workflow_runs(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(trigger_id,event_id)
 );
 `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
 ALTER TABLE credentials DROP CONSTRAINT credentials_kind_check,
 ADD CONSTRAINT credentials_kind_check CHECK(kind IN ('apiKey','bearer'));
 DROP TABLE workflow_trigger_events,workflow_triggers;
 ALTER TABLE workflow_versions DROP CONSTRAINT webhook_version_owner;
 `);
  }
}
