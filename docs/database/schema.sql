-- Read-only inspection after the TypeORM migrations have run.
-- The DDL is maintained in packages/database/src/migrations.
SELECT table_name, column_name, data_type, is_nullable, column_default, generation_expression
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name IN (
    'workflow_error_handlers', 'workflow_schedules', 'workflow_schedule_occurrences', 'workflow_triggers', 'workflow_trigger_events', 'credentials', 'users', 'workspaces', 'workspace_members', 'workflows', 'workflow_versions',
    'workflow_nodes', 'workflow_edges', 'workflow_runs', 'workflow_run_transitions', 'node_attempts', 'loop_batches', 'reused_node_outputs'
  )
ORDER BY table_name, ordinal_position;

SELECT c.relname AS table_name, con.conname AS constraint_name,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
WHERE c.relnamespace = current_schema()::regnamespace
  AND c.relname IN (
    'workflow_error_handlers', 'workflow_schedules', 'workflow_schedule_occurrences', 'workflow_triggers', 'workflow_trigger_events', 'credentials', 'users', 'workspaces', 'workspace_members', 'workflows', 'workflow_versions',
    'workflow_nodes', 'workflow_edges', 'workflow_runs', 'workflow_run_transitions', 'node_attempts', 'loop_batches', 'reused_node_outputs'
  )
ORDER BY table_name, constraint_name;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = current_schema()
ORDER BY tablename, indexname;

SELECT event_object_table, trigger_name, event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = current_schema()
ORDER BY event_object_table, trigger_name, event_manipulation;
