import type { MigrationInterface, QueryRunner } from "typeorm";
export class WorkflowOrganization1797570000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query("ALTER TABLE workflows ADD COLUMN organization jsonb");
  }
  async down(runner: QueryRunner) {
    await runner.query("ALTER TABLE workflows DROP COLUMN organization");
  }
}
