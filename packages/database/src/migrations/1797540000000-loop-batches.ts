import type { MigrationInterface, QueryRunner } from "typeorm";

export class LoopBatches1797540000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
    CREATE TABLE loop_batches (
      run_id uuid NOT NULL,
      node_key text NOT NULL,
      batch integer NOT NULL CHECK (batch BETWEEN 1 AND 1000),
      attempt integer NOT NULL,
      items jsonb NOT NULL CHECK (jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 1000),
      completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (run_id,node_key,batch),
      FOREIGN KEY (run_id,node_key,attempt) REFERENCES node_attempts(run_id,node_key,attempt) ON DELETE CASCADE
    )
  `);
  }
  async down(runner: QueryRunner) {
    await runner.query("DROP TABLE loop_batches");
  }
}
