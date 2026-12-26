# PostgreSQL design for Workflow Engine

The nineteen TypeORM migrations create nineteen application tables. Seventeen have entity mappings. The retry service queries `reused_node_outputs` directly. The [connection options](../../packages/database/src/options.ts) register the [workspace entities](../../packages/database/src/entities/workspace.entity.ts), [workflow graph](../../packages/database/src/entities/workflow.entity.ts) and [execution history](../../packages/database/src/entities/workflow-run.entity.ts). The [graph migration](../../packages/database/src/migrations/1797438000000-workflow-graph.ts) upgrades the original prompt-list schema. Use [schema.sql](schema.sql) for read-only inspection after migration.

The [Error Trigger migration](../../packages/database/src/migrations/1797560000000-error-handlers.ts) adds workflow_error_handlers, a unique error_of run reference and an index for pending handler dispatch. See [delivery and rollback](../ERROR_TRIGGER.md#delivery-and-operations).

The [Wait migration](../../packages/database/src/migrations/1797550000000-durable-wait.ts) adds the waiting status, indexed resume_at deadline and same-version wait_node reference. Only waiting runs have a deadline. The active retry index covers all unfinished retries. Downgrade requires draining suspended and resumed runs and retains the enum label for historical transitions.

[Canvas annotations](../../packages/database/src/migrations/1797500000000-canvas-annotations.ts) adds `workflow_versions.annotations` as a JSONB array with an empty default and up to 40 items. The `guard_annotations` trigger rejects changes after publication, including during author removal. Rolling this migration back discards notes and groups.

The [webhook migration](../../packages/database/src/migrations/1797520000000-webhooks.ts) adds an inbound credential kind and two trigger tables. A rollback drops captured samples, activation state and deduplication history. It fails if webhook credentials still exist, including revoked metadata. Run history retains the original event as input.

The [schedule migration](../../packages/database/src/migrations/1797530000000-schedules.ts) adds due and pending dispatch indexes. Stop the scheduler before rollback. Rollback removes schedules and occurrence records while preserving runs.

[Step](../../packages/database/src/migrations/1797590000000-step.ts) adds workflow_runs.step_pending, a non-null boolean defaulting to false. Drain stepping runs before downgrade. [Templates](../../packages/database/src/migrations/1797600000000-templates.ts) stores portable snapshots in workflow_templates with a UUID key, workspace FK, category, JSONB snapshot and creation time. Downgrade deletes all shared templates.

[Conditional debugging](../../packages/database/src/migrations/1797610000000-debug.ts) adds nullable JSONB workflow_runs.debug_policy. The worker stores the selected scalar condition and terminal failure hold here. A failure hold commits the failed attempt before suspension. Releasing it finalizes the run through the normal failure transition without invoking the executor again. Drain debug runs before rolling the column back.

## Relationships

```mermaid
erDiagram
    users ||--o{ workspace_members : joins
    workspaces ||--o{ workspace_members : grants
    workflows ||--o| workflow_schedules : schedules
    workflow_schedules ||--o{ workflow_schedule_occurrences : admits
    workflow_runs ||--o| workflow_schedule_occurrences : executes
    workflows ||--o| workflow_schedules | Activation | Active version and next time are both set or both null. |
| workflow_schedule_occurrences | Dispatch | Unique workflow and scheduled instant, unique run ID and nullable dispatch time. |
| workflow_triggers : configures
    workflow_versions o|--o| workflow_schedules | Activation | Active version and next time are both set or both null. |
| workflow_schedule_occurrences | Dispatch | Unique workflow and scheduled instant, unique run ID and nullable dispatch time. |
| workflow_triggers : activates
    workflow_triggers ||--o{ workflow_trigger_events : accepts
    workflow_runs ||--o| workflow_trigger_events : processes
    workspaces ||--o{ credentials : owns
    workspaces ||--o{ workflows : owns
    workflows ||--|{ workflow_versions : has
    workflow_versions ||--o{ workflow_nodes : contains
    workflow_nodes ||--o{ workflow_edges : sends
    workflow_nodes ||--o{ workflow_edges : receives
    workflow_versions ||--o{ workflow_runs : executes
    workflow_runs ||--o{ workflow_run_transitions : tracks
    workflow_runs ||--o{ node_attempts : records
    workflow_nodes ||--o{ node_attempts : identifies
    workflow_runs ||--o{ reused_node_outputs : reuses
    node_attempts ||--o{ reused_node_outputs : supplies
```

| Table                         | Purpose                                                 | Key decision                                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users                         | Identity from an external sign-in provider              | Issuer and subject together identify a user.                                                                                                                         |
| workspaces                    | Personal or shared library                              | Personal libraries have one member.                                                                                                                                  |
| workspace_members             | Membership and role                                     | One role per user per workspace.                                                                                                                                     |
| workflow_schedules            | Activation                                              | Active version and next time are both set or both null.                                                                                                              |
| workflow_schedule_occurrences | Dispatch                                                | Unique workflow and scheduled instant, unique run ID and nullable dispatch time.                                                                                     |
| workflow_triggers             | Stable webhook address and listener state               | Activation references a published version owned by that workflow. Test capture expires independently.                                                                |
| workflow_trigger_events       | Delivery deduplication                                  | Each (trigger ID, event ID) identifies a unique workflow run across activations.                                                                                     |
| credentials                   | Workspace API keys, bearer tokens and webhook secrets   | Revocation clears the key ID and ciphertext. The [migration](../../packages/database/src/migrations/1797510000000-credentials.ts) drops all credentials on rollback. |
| workflows                     | Stable identity, title, description and archive time    | Keep existing text IDs and API timestamps.                                                                                                                           |
| workflow_versions             | Draft or published definition                           | Unique version number per workflow and at most one draft.                                                                                                            |
| workflow_nodes                | Node configuration and canvas position                  | A node key is local to a version. Store type-specific settings in JSONB.                                                                                             |
| workflow_edges                | Connections between named ports                         | Both endpoints must belong to the same version.                                                                                                                      |
| workflow_runs                 | One invocation, its input, result and timing            | Only published versions can run.                                                                                                                                     |
| workflow_run_transitions      | Status changes for a run                                | Read in sequence order. Deleting a run deletes its history.                                                                                                          |
| node_attempts                 | One attempt at a node, including model usage and errors | Retries increment the attempt number. The node must belong to the run's version.                                                                                     |
| reused_node_outputs           | Retry provenance                                        | Each reused output references a specific source attempt.                                                                                                             |

## Run history

The [migration](../../packages/database/src/migrations/1797456000000-run-transitions.ts) adds [workflow_run_transitions](../../packages/database/src/entities/run-transition.entity.ts). Each row stores the previous and next `run_status`, event name, JSONB metadata and event time. The database assigns a sequence to order events even when timestamps match. Initial queuing and changes made before migration have no history rows.

Use [RunTransitionsService](../../apps/api/src/modules/executions/services/run-transitions.service.ts) to change a run. The service delegates to the [orchestrator](../../packages/orchestrator/src/orchestrator.ts) and [engine runtime](../../packages/engine/src/core/workflow-runtime.ts), which applies `@workflow/fsm`. The [TypeORM store](../../packages/database/src/adapters/typeorm-execution-store.ts) locks the run and commits the run, attempt and history changes together. Direct SQL or repository updates bypass history.

```ts
const history = await transitions.history(runId);
```

## Worker leases

The [lease migration](../../packages/database/src/migrations/1797460000000-worker-leases.ts) adds `worker_token`, `lease_until` and `recovery_count` to `workflow_runs`. An index covers leased runs by expiration. Unleased rows have a null token and deadline. The worker checks ownership under the row lock before each attempt write. Terminal transitions clear both lease fields.

A takeover keeps the existing `running` state and original start time. The recovery count and interrupted attempts record the takeover. Use this query to find worker runs awaiting recovery.

```sql
SELECT id, started_at, lease_until, recovery_count
FROM workflow_runs
WHERE status = 'running' AND lease_until <= statement_timestamp()
ORDER BY lease_until;
```

## Graph publication and worker lifecycle

1. An editor saves a two-node draft. Its nodes are `step-1` and `step-2`, connected from `out` to `in`. Coordinates control presentation. Edges control execution.
2. Publishing locks the workflow row, validates the graph and sets `published_at` in one transaction. Saving edits after publication writes the submitted graph to a new draft. Earlier runs continue to reference the original version.
3. A worker claims a queued run and records a new attempt for every retry. For example, two attempts at the second node produce two rows with the same run ID and node key.
4. Archive workflows with history. A foreign key prevents removal of a version with runs. Define a retention policy before allowing permanent deletion.

## Current API

The API serves active workflows from one local workspace. Production access uses write and read-only credentials. Membership rows are reserved for future multi-user authorization.

The [playground migration](../../packages/database/src/migrations/1797470000000-playground.ts) marks existing workflows as `is_playground = false`. Playground graphs store labels alongside the existing node coordinates. The [playground API](../../apps/api/src/modules/workflows/workflows.controller.ts) scopes requests to active playground workflows in the local workspace. Updates and publication check `revision` under a row lock and increment it on success. A stale revision returns HTTP 409. Worker jobs reference an immutable published version through the run ID.

PostgreSQL enforces one draft per workflow, same-version connections, published-only runs and attempt ownership. Triggers prevent changes to published graph definitions. The execution engine checks for cycles before calling a node handler. See [distributed execution](../../README.md#distributed-execution-with-bullmq) for worker delivery and recovery. See the [API access guide](../../apps/api/README.md).

## Upgrade

1. Stop the old API and back up PostgreSQL before running the updated API. The API runs migrations on initialization. The previous API requires the old `steps` column.
2. Start the rebuilt API. The migration places existing workflows in the local workspace, adds a version-one draft for each, converts prompts by position, and checks the reconstructed lists before dropping `steps`. Empty workflows and duplicate prompts are preserved.
3. Check the library with the updated API. To revert, stop the updated app and restore the backup with the previous app version. The migration refuses a lossy downgrade because linear prompt lists cannot store graph history.

## Verification

See the [verification guide](fix.md) for the schema inspection checks.

Run `sh docs/database/verify.sh` from the repository root with PostgreSQL running. The test role needs permission to create a database. Tests use a randomly named database, load [synthetic workflows](fixture.sql) into the old schema, run the actual TypeORM migration and [check constraints](check.sql), then remove the test database.

## Manual retries

The [retry migration](../../packages/database/src/migrations/1797480000000-run-retries.ts) adds `retry_of` and `retry_node` to `workflow_runs`. Deploy the updated API and workers together before enabling retries. Older workers cannot read the saved checkpoints.

`POST /playground/workflows/:id/runs/:runId/retry` locks the failed run and checks the failure transition and final node attempt. The server creates a queued run for the same version and input. One active retry is allowed per source run. The transaction also writes `reused_node_outputs` references to successful attempts, including outputs inherited through earlier retries. No synthetic attempts are recorded. Dispatch happens after commit, with the queued run ID available for redelivery if Redis is unavailable.

A worker restores these references before scheduling. Lease recovery combines inherited outputs with successful attempts from the retry. The original failed run stays terminal. Failures without an identifiable failed node are ineligible.

## Cancellation from history

`POST /playground/workflows/:id/runs/:runId/cancel` locks the run in the active local workflow and uses the engine's cancel transition. The transaction records one cancellation, closes running attempts and releases the worker lease. Repeating a cancellation returns success. If completion or failure won the race, the API returns HTTP 409 and preserves the result.

After commit, the API tries to remove the queued job from BullMQ. A Redis outage or concurrent delivery cannot restart a cancelled run because workers check the locked PostgreSQL state before starting. No worker process is terminated.

## Full reruns

`POST /playground/workflows/:id/runs/:runId/rerun` accepts `{}` to repeat the selected run's effective manual trigger input or `{"input":{"total":10}}` to replace it. The input must be a JSON object. The API selects the version from the scoped source run and dispatches the new run after commit. Each request creates an independent run, even if the source is still active.

The [rerun migration](../../packages/database/src/migrations/1797490000000-run-reruns.ts) links `rerun_of` to a run of the same version. The API stores the resolved object in `workflow_runs.input` and sets `use_run_input`. A worker applies that value to its in-memory trigger configuration, leaving the published graph intact. A full rerun starts without reused outputs. A subsequent failed-node retry inherits the input flag and the new run's checkpoints. Upgrade the API and workers together before allowing reruns.

## Loop checkpoints

[LoopBatches1797540000000](../../packages/database/src/migrations/1797540000000-loop-batches.ts) adds `loop_batches`. Let the upgraded API apply migrations before starting updated workers. Each row stores a completed batch of item data, subject to the same access and retention precautions as node output. The primary key spans run ID, node key and batch number. A cascading foreign key records the attempt that produced the batch. Recovery can span multiple attempts. Stop writers and drain active loops before rollback. Downgrading drops all saved batches and progress.

The organization migration adds nullable workflows.organization JSONB. PUT /playground/workflows/:id/organization takes folder (60 characters), tags (up to 12 of 60 characters), favorite and revision (start at zero). A row lock protects this independent counter. Stale writes return 409. GET /playground/workflows includes organization or null. Downgrade discards shared preferences.
