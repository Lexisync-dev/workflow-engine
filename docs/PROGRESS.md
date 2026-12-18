# Implementation progress

Last reviewed 2026-12-18 at `e0f3215`. [Handoff](HANDOFF.md) gives the exact stopping point. [Roadmap](ROADMAP.md) tracks future work. Commit IDs below are local Git evidence. Use `git show --stat <id>` to follow a milestone.

## Frontend phase 1 · 2026-12-18

On `frontend-workflow-library` based on `b748162`, the [library](../apps/web/features/workflow-library) includes URL search and sorting, list and grid views, browser-local stars and draft recovery, execution links, three quick starts and loading, empty and retry states. [New workflow](../apps/web/app/workflows/new/page.tsx) starts blank and switches to a saved workflow URL on first successful save. The editor redesign is pending.

## Delivered milestones

| History                                                      | Shipped in the repository                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0dc096f`, `b55e252`, `33bb9d5`                              | Bun/Turbo monorepo, Nest and Next applications, PostgreSQL via TypeORM, containers, rootless Podman, CI, Husky and early React Flow editor. Historical prompt designs have been replaced.                                                    |
| `25d315c`, `9e05dd8`, `e5f8f5a`                              | Graph algorithms, typed run/attempt state machines, PostgreSQL transition ledger with atomic writes.                                                                                                                                         |
| `6da2890`, `f62701e`, `8f0119e`, `c06e778`                   | Editable graph execution, standalone engine, bounded parallel scheduling, Redis/BullMQ workers, leased ownership and interrupted-run recovery. The old warning that any worker crash strands a run is outdated for leased executions.        |
| `f2cddb1`, `a8b09cd`, `f5883b3`, `82d1849`, `121da0d`        | Save, publish, dispatch, node-by-node execution inspection, retry from failure, cancel queued/running work and rerun with the same or edited object.                                                                                         |
| `54ff362` (PR #4), including `2383443`, `dbb4c51`, `2a073f1` | App and package boundaries, split API and worker processes, shared TypeScript and test fixtures, API validation and token policy, in-process execution, handler deadlines, PostgreSQL verification and removal of legacy prompt CRUD/import. |
| `661c258`, `96697ec`, `dabc963`, `3da2cea`, `dad8352`        | Structured logging, metrics, traces, Collector and provisioned dashboards. Run history gained native Loki/Tempo views, production Grafana separation and Bun mode switches.                                                                  |
| `7c0cdd4`                                                    | Nest naming cleanup, feature-specific DTOs, query/command helpers, middleware, tests and planning documents. Existing OpenAPI paths and schemas were compared during the refactor.                                                           |
| `9491a6b` merged by `e0f3215` (PR #5)                        | Expressions workspace, editor picker and validation, dynamic Set Field/Math/Condition values, ancestor access during normal and restored execution, fixed-value compatibility, tests and docs.                                               |

## What works today

- **Editing.** Saved library, direct editor and history routes, independent scratch draft, browser restore, example graph, node palette, renaming, positioning, settings, connection picker, named ports, cycle and duplicate checks, deletion of nodes/edges, validation and execution feedback. [Web features](../apps/web/features).
- **Lifecycle.** Revision-checked saves, distinct draft and published versions, preview rollback, published worker runs and immediate in-process alternative. Six built-ins cover manual input, object field updates, numeric transforms, branching, merging and output. [Node registry](../packages/nodes/src/registry.ts).
- **Execution.** Deterministic input ordering, inactive branches, skip propagation, JSON isolation, per-node attempt records, run status transitions, bounded execution options, duplicate delivery handling, heartbeat and recovery. Graceful worker lifecycle. [Engine guide](../packages/engine/README.md).
- **Inspection.** Latest status, paginated run history, node inputs and outputs, attempt times/errors, retry provenance, edited reruns, cancellation and uncertain-delivery retry. Active details poll. Native logs and span timelines have refresh, empty and unavailable states. Local dashboard drill-down is optional. [Execution UI](../apps/web/features/executions).
- **Operations.** Local and production access, read-only token support at the API, request validation, sanitized HTTP errors, DB health, local OpenAPI, rootless Podman and Docker Compose, backups, build and test automation. See [verification](PROJECT_CONTEXT.md#verification-matrix).

## Defects, limitations and open questions

### Reproduced at this baseline

**Expression delimiter inside a quoted key.** In [parser.ts](../packages/expressions/src/parser.ts), the closing delimiter is located before quoted path tokens are parsed. With input `{"a}}b":12}`, evaluating `{{ $json["a}}b"] }}` raises `ExpressionError` instead of returning 12. A normal quoted field returned 12 in the same check. Quoted keys with escapes are also outside today's grammar. Add an explicit test before choosing a quote-aware scanner or documenting a narrower key grammar. No code fix was made in this documentation pass.

### Code observations to reproduce before changing behavior

- [ExpressionField](../apps/web/features/workflow-editor/components/ExpressionField.tsx) replaces the entire text on first insertion when there is no opening delimiter and the selection is collapsed. This is useful for replacing a default but can discard a typed prefix. Reproduce with `Total ` and an end caret. Define the intended replacement rule and cover keyboard use.
- [Run dispatch](../apps/api/src/modules/executions/executions.service.ts) returns `dispatched: true` for a run no longer queued without publishing another job. Treat it as an idempotent acknowledgement. A client must inspect status to know what happened.
- [Run history](../apps/api/src/modules/executions/queries/run-history.query.ts) shows inputs routed by edges. An expression can also read a non-immediate ancestor. That lookup is not recorded as a distinct input dependency. Inspect the source node's saved output if troubleshooting.
- [Scheduling](../packages/engine/src/planning/scheduler.ts) retains completed outputs for ancestor lookup and clones a referenced output on read. The editor's graph and input limits are not a general memory budget. Measure larger workflows before lifting limits.

### Known operational limits

- Queue publication and committing the run are separate operations. A lost delivery can leave a queued row. Use Retry delivery on that run. Automatic expired-lease recovery does not address an unleased running row. Inspect [lease diagnostics](database/README.md#worker-leases) before manual intervention.
- Cancellation closes durable state and discards late outputs. It cannot forcibly stop a non-cooperative handler or reverse an external side effect. Preview rollback only affects database work in its transaction.
- Older workflows without the playground flag are excluded from the library. Historical prompt nodes have no current built-in executor. There is no public workflow archive/delete endpoint or general import/export UI.
- A workspace schema exists, but the application has no user sign-up, interactive account sessions, enforced member roles or per-tenant telemetry authorization. Production access still shares one workspace. Browser drafts can survive page reloads and sign-in changes.
- No credential vault, arbitrary outbound HTTP action, webhook/cron trigger, AI provider, durable wait/resume or cyclic graph execution is registered. The editor has reference suggestions, not inferred nested field completion or live evaluation of a selected expression. Published versions do not pin executor implementation versions.
- Telemetry is asynchronous, filtered, bounded and expiring. Empty logs or traces can reflect retention or collection timing. Distinguish missing data from store errors. Durable history comes from PostgreSQL.

## Verification evidence

The expression implementation pass reported 94 passing tests including Redis-enabled integration tests, 19 workspace typechecks, boundary checks and production builds. The rebuilt local stack was tested with preview and real worker dispatch. A browser test rejected a function call, inserted stable references, published a four-node graph and switched branches correctly on edited rerun. Earlier production-mode checks rejected anonymous API, web and Grafana access and returned native telemetry without dashboard URLs. These are historical results, not a guarantee about later checkouts.

During the documentation pass, the local catalog and OpenAPI paths were inspected read-only. The focused command `bun test packages/expressions/tests packages/engine/tests apps/web/tests/playground.test.mjs` passed 24 tests. Full CI, production-mode switching and image builds were not repeated. See [handoff](HANDOFF.md) for current environment assumptions.
