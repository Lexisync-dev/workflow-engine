import type { MigrationInterface, QueryRunner } from "typeorm";

export class CanvasAnnotations1797500000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    // The original published-version guard allows author nullification. Guard
    // annotations separately so that exception cannot change the canvas.
    await runner.query(`
    ALTER TABLE workflow_versions ADD COLUMN annotations jsonb NOT NULL DEFAULT '[]'::jsonb
      CHECK (jsonb_typeof(annotations)='array' AND jsonb_array_length(annotations)<=40);
    CREATE FUNCTION guard_published_annotations() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'Published annotations are immutable' USING ERRCODE = '23514';
    END $$;
    CREATE TRIGGER guard_annotations BEFORE UPDATE ON workflow_versions
      FOR EACH ROW WHEN (OLD.published_at IS NOT NULL AND NEW.annotations IS DISTINCT FROM OLD.annotations)
      EXECUTE FUNCTION guard_published_annotations();
  `);
  }
  async down(runner: QueryRunner) {
    await runner.query(`
    DROP TRIGGER guard_annotations ON workflow_versions;
    DROP FUNCTION guard_published_annotations();
    ALTER TABLE workflow_versions DROP COLUMN annotations;
  `);
  }
}
