import type { MigrationInterface, QueryRunner } from "typeorm";

export class Playground1797470000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE workflows
     ADD COLUMN is_playground boolean NOT NULL DEFAULT false,
     ADD COLUMN revision integer NOT NULL DEFAULT 1;
     ALTER TABLE workflow_nodes ADD COLUMN label text NOT NULL DEFAULT ''`);
  }
  async down(runner: QueryRunner) {
    await runner.query(`ALTER TABLE workflow_nodes DROP COLUMN label;
     ALTER TABLE workflows DROP COLUMN revision, DROP COLUMN is_playground`);
  }
}
