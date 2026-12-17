import type { MigrationInterface, QueryRunner } from "typeorm";

export class WorkflowGraph1797438000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_issuer text NOT NULL,
  auth_subject text NOT NULL,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (auth_issuer, auth_subject)
);

CREATE TABLE workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
  workspace_id uuid REFERENCES workspaces ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','editor','viewer')),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX memberships_by_user ON workspace_members (user_id, workspace_id);

-- Assign existing workflows to an unclaimed workspace. Grant access separately.
ALTER TABLE workflows ADD COLUMN workspace_id uuid REFERENCES workspaces;
INSERT INTO workspaces (id,name) VALUES ('00000000-0000-4000-8000-000000000001','Local workspace');
UPDATE workflows SET workspace_id = '00000000-0000-4000-8000-000000000001';
ALTER TABLE workflows ALTER COLUMN workspace_id SET NOT NULL;
ALTER TABLE workflows ADD COLUMN archived_at timestamptz;
CREATE INDEX active_workflows ON workflows (workspace_id, "updatedAt" DESC, id DESC)
  WHERE archived_at IS NULL;

CREATE TABLE workflow_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id text NOT NULL REFERENCES workflows ON DELETE CASCADE,
  version_no integer NOT NULL CHECK (version_no > 0),
  created_by uuid REFERENCES users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz CHECK (published_at >= created_at),
  UNIQUE (workflow_id, version_no)
);
CREATE UNIQUE INDEX one_draft ON workflow_versions (workflow_id)
  WHERE published_at IS NULL;

CREATE TABLE workflow_nodes (
  version_id uuid REFERENCES workflow_versions ON DELETE CASCADE,
  node_key text CHECK (btrim(node_key) <> ''),
  kind text NOT NULL CHECK (btrim(kind) <> ''),
  config jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(config) = 'object'),
  x real NOT NULL DEFAULT 0,
  y real NOT NULL DEFAULT 0,
  PRIMARY KEY (version_id, node_key)
);

CREATE TABLE workflow_edges (
  version_id uuid NOT NULL,
  source_key text NOT NULL,
  source_port text NOT NULL DEFAULT 'out',
  target_key text NOT NULL,
  target_port text NOT NULL DEFAULT 'in',
  PRIMARY KEY (version_id, source_key, source_port, target_key, target_port),
  FOREIGN KEY (version_id, source_key) REFERENCES workflow_nodes ON DELETE CASCADE,
  FOREIGN KEY (version_id, target_key) REFERENCES workflow_nodes ON DELETE CASCADE,
  CHECK (source_key <> target_key)
);
CREATE INDEX incoming_edges ON workflow_edges (version_id, target_key);

-- Build a linear graph for every existing prompt list, including repeated prompts.
INSERT INTO workflow_versions (workflow_id, version_no, created_at)
SELECT id, 1, "updatedAt" FROM workflows;

INSERT INTO workflow_nodes (version_id, node_key, kind, config, x)
SELECT v.id, 'step-' || s.n, 'prompt', jsonb_build_object('prompt', s.prompt), (s.n - 1) * 300
FROM workflows w JOIN workflow_versions v ON v.workflow_id = w.id
CROSS JOIN LATERAL jsonb_array_elements_text(w.steps) WITH ORDINALITY AS s(prompt, n);

INSERT INTO workflow_edges (version_id, source_key, target_key)
SELECT v.id, 'step-' || n, 'step-' || (n + 1)
FROM workflows w JOIN workflow_versions v ON v.workflow_id = w.id
CROSS JOIN LATERAL generate_series(1, jsonb_array_length(w.steps) - 1) AS n;

-- A foreign key to a published version prevents a draft from being executed.
ALTER TABLE workflow_versions ADD COLUMN published boolean
  GENERATED ALWAYS AS (published_at IS NOT NULL) STORED NOT NULL;
ALTER TABLE workflow_versions ADD UNIQUE (id, published);

CREATE TYPE run_status AS ENUM ('queued','running','succeeded','failed','cancelled');
CREATE TABLE workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL,
  published boolean NOT NULL DEFAULT true CHECK (published),
  FOREIGN KEY (version_id, published) REFERENCES workflow_versions (id, published),
  requested_by uuid REFERENCES users ON DELETE SET NULL,
  status run_status NOT NULL DEFAULT 'queued',
  input jsonb,
  output jsonb,
  error_message text,
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz CHECK (started_at >= queued_at),
  finished_at timestamptz CHECK (finished_at >= coalesce(started_at, queued_at)),
  CHECK ((status IN ('succeeded','failed','cancelled')) = (finished_at IS NOT NULL)),
  CHECK (status <> 'queued' OR started_at IS NULL),
  CHECK (status IN ('queued','cancelled') OR started_at IS NOT NULL),
  UNIQUE (id, version_id)
);
CREATE INDEX version_history ON workflow_runs (version_id, queued_at DESC);
CREATE INDEX pending_runs ON workflow_runs (queued_at, id) WHERE status = 'queued';

CREATE TABLE node_attempts (
  run_id uuid NOT NULL,
  version_id uuid NOT NULL,
  node_key text NOT NULL,
  attempt integer NOT NULL CHECK (attempt > 0),
  status run_status NOT NULL DEFAULT 'running' CHECK (status <> 'queued'),
  model text,
  input_tokens integer CHECK (input_tokens >= 0),
  output_tokens integer CHECK (output_tokens >= 0),
  output jsonb,
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz CHECK (finished_at >= started_at),
  CHECK ((status = 'running') = (finished_at IS NULL)),
  PRIMARY KEY (run_id, node_key, attempt),
  FOREIGN KEY (run_id, version_id) REFERENCES workflow_runs (id, version_id) ON DELETE CASCADE,
  FOREIGN KEY (version_id, node_key) REFERENCES workflow_nodes
);
CREATE INDEX attempts_by_node ON node_attempts (version_id, node_key);

-- Verify the conversion before retiring the prompt list.
DO $$
BEGIN
 IF EXISTS (
   SELECT FROM workflows w JOIN workflow_versions v ON v.workflow_id = w.id
   WHERE w.steps IS DISTINCT FROM COALESCE((
     SELECT jsonb_agg(n.config->'prompt' ORDER BY n.x)
     FROM workflow_nodes n WHERE n.version_id = v.id
   ), '[]'::jsonb)
 ) THEN RAISE EXCEPTION 'Workflow prompts failed to round-trip'; END IF;
END $$;
ALTER TABLE workflows DROP COLUMN steps;
DROP INDEX workflows_updated_idx;

-- Serialize publication with graph changes, including writes outside the API.
CREATE FUNCTION guard_graph_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT FROM (SELECT published_at FROM workflow_versions
    WHERE id IN (CASE WHEN TG_OP <> 'INSERT' THEN OLD.version_id END,
                 CASE WHEN TG_OP <> 'DELETE' THEN NEW.version_id END)
    ORDER BY id FOR UPDATE) AS locked WHERE published_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Published workflow graphs are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER guard_nodes BEFORE INSERT OR UPDATE OR DELETE ON workflow_nodes
  FOR EACH ROW EXECUTE FUNCTION guard_graph_write();
CREATE TRIGGER guard_edges BEFORE INSERT OR UPDATE OR DELETE ON workflow_edges
  FOR EACH ROW EXECUTE FUNCTION guard_graph_write();

CREATE FUNCTION guard_published_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Allow ON DELETE SET NULL when an author account is removed.
  IF TG_OP = 'UPDATE' AND NEW.created_by IS NULL
     AND (NEW.id, NEW.workflow_id, NEW.version_no, NEW.created_at, NEW.published_at)
       IS NOT DISTINCT FROM (OLD.id, OLD.workflow_id, OLD.version_no, OLD.created_at, OLD.published_at)
  THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Published workflow versions are immutable' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER guard_version BEFORE UPDATE OR DELETE ON workflow_versions
  FOR EACH ROW WHEN (OLD.published_at IS NOT NULL) EXECUTE FUNCTION guard_published_version();
`);
  }
  async down(): Promise<void> {
    throw new Error(
      "Graph history and memberships cannot be represented by prompt lists. Restore the pre-migration backup.",
    );
  }
}
