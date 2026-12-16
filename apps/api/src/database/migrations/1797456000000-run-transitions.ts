import type { MigrationInterface, QueryRunner } from "typeorm";

export class RunTransitions1797456000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
      CREATE TABLE workflow_run_transitions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        sequence bigserial,
        run_id uuid NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
        from_status run_status NOT NULL,
        to_status run_status NOT NULL,
        event varchar(64) NOT NULL CHECK (btrim(event) <> ''),
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CHECK (from_status <> to_status)
      );
      CREATE UNIQUE INDEX run_transition_history ON workflow_run_transitions (run_id, sequence);
    `);
  }

  async down(runner: QueryRunner) {
    await runner.query("DROP TABLE workflow_run_transitions");
  }
}
