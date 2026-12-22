import type { MigrationInterface, QueryRunner } from "typeorm";
export class Templates1797600000000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(
      `CREATE TABLE workflow_templates(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),category varchar(60) NOT NULL, snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());CREATE INDEX template_order ON workflow_templates(workspace_id,created_at DESC)`,
    );
  }
  async down(r: QueryRunner) {
    await r.query("DROP TABLE workflow_templates");
  }
}
