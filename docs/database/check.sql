DO $$
DECLARE
  v uuid := (SELECT id FROM workflow_versions WHERE workflow_id = 'example');
  other uuid := (SELECT id FROM workflow_versions WHERE workflow_id = 'empty');
  r uuid;
BEGIN
  ASSERT (SELECT count(*) FROM workflow_versions) = 2;
  ASSERT NOT EXISTS (SELECT FROM workflow_nodes WHERE version_id = other);
  ASSERT (SELECT array_agg(config->>'prompt' ORDER BY x) FROM workflow_nodes WHERE version_id = v)
    = ARRAY['Extract facts','Summarize','Summarize'];
  ASSERT (SELECT count(*) FROM workflow_edges WHERE version_id = v) = 2;
  ASSERT EXISTS (SELECT FROM workflow_edges WHERE version_id = v AND source_key='step-2' AND target_key='step-3');
  BEGIN
    INSERT INTO workflow_versions(workflow_id,version_no) VALUES ('example',2);
    RAISE EXCEPTION 'Second draft accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  INSERT INTO workflow_nodes(version_id,node_key,kind) VALUES (other,'other','prompt');
  BEGIN
    INSERT INTO workflow_edges(version_id,source_key,target_key) VALUES (v,'step-1','other');
    RAISE EXCEPTION 'Cross-version edge accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO workflow_runs(version_id) VALUES(v);
    RAISE EXCEPTION 'Draft execution accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  UPDATE workflow_versions SET published_at = now() WHERE id = v;
  INSERT INTO workflow_versions(workflow_id,version_no) VALUES ('example',2);
  INSERT INTO workflow_runs(version_id,status,started_at) VALUES(v,'running',now()) RETURNING id INTO r;
  BEGIN
    INSERT INTO node_attempts(run_id,version_id,node_key,attempt) VALUES (r,other,'other',1);
    RAISE EXCEPTION 'Wrong run version accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  INSERT INTO node_attempts(run_id,version_id,node_key,attempt,status,finished_at)
    VALUES (r,v,'step-1',1,'failed',now()),(r,v,'step-1',2,'succeeded',now());
  UPDATE workflow_runs SET status='succeeded',finished_at=now() WHERE id=r;
END $$;

DO $$
BEGIN
  BEGIN
    UPDATE workflow_nodes SET config = '{}' WHERE version_id IN
      (SELECT id FROM workflow_versions WHERE published);
    RAISE EXCEPTION 'Changed published graph';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE workflow_versions SET published_at=NULL WHERE published;
    RAISE EXCEPTION 'Unpublished a historical version';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;
