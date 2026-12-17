import type { MigrationInterface, QueryRunner } from "typeorm";

export class WorkerLeases1797460000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
    ALTER TABLE workflow_runs
      ADD COLUMN worker_token uuid,
      ADD COLUMN lease_until timestamptz,
      ADD COLUMN recovery_count integer NOT NULL DEFAULT 0 CHECK (recovery_count >= 0),
      ADD CONSTRAINT valid_worker_lease CHECK (
        (worker_token IS NULL AND lease_until IS NULL) OR
        (worker_token IS NOT NULL AND lease_until IS NOT NULL AND status = 'running')
      );
    CREATE INDEX expiring_worker_runs ON workflow_runs (lease_until, id)
      WHERE lease_until IS NOT NULL;
  `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
    DROP INDEX expiring_worker_runs;
    ALTER TABLE workflow_runs DROP CONSTRAINT valid_worker_lease,
      DROP COLUMN recovery_count, DROP COLUMN lease_until, DROP COLUMN worker_token;
  `);
  }
}
