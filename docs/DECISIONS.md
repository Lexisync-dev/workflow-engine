# Architecture decision record

These accepted decisions summarize implemented behavior or explicit project direction through `e0f3215`. Revisit them deliberately. For a change, append a dated entry with the evidence, rejected tradeoff, compatibility impact and migration or rollback path. Keep proposals in the [roadmap](ROADMAP.md).

## D01 · General workflow automation

**Accepted.** DAG nodes, typed configuration, named ports and durable attempts are the core model. Prompt-list CRUD was retired in `2383443`. Future model calls belong in integrations. Keep legacy migrations and fixtures so existing database upgrades remain testable. See the [graph migration](../packages/database/src/migrations/1797438000000-workflow-graph.ts).

## D02 · Workspaces separate product code from runtime infrastructure

**Accepted.** Bun workspaces and Turbo provide one repository with independently built API, worker and web apps. Share domain structures through types, HTTP shapes through contracts, presentation metadata through node definitions and executable handlers through server-only nodes. Keep the engine independent of persistence and frameworks. Tests can compose applications where production code cannot. The tradeoff is explicit registration of dependencies, package boundaries and runtime packaging. See [boundary checks](../scripts/check-boundaries.mjs) and PR #4.

## D03 · PostgreSQL owns definitions and execution truth

**Accepted.** Use TypeORM with explicit migrations instead of schema synchronization. Relational keys enforce version, node and run ownership. JSONB carries varying configuration and results. Published definitions are immutable, with at most one draft and optimistic revision checks under a lock. This preserves history and retry inputs while adding migration and storage costs. API startup runs migrations. Worker startup must leave migration ownership with the API.

## D04 · Separate scheduling, lifecycle and infrastructure

**Accepted.** Graph establishes dependencies, engine schedules handlers, FSM decides legal transitions, orchestrator adds leases and deadlines, database commits records. PostgreSQL uses the `run_status` enum for states. Transition event names are constrained text validated through application logic, not a separate SQL event enum. Initial queue insertion has no transition. Do not repair history by writing status directly. See [transitions migration](../packages/database/src/migrations/1797456000000-run-transitions.ts) and [runtime](../packages/engine/src/core/workflow-runtime.ts).

## D05 · Delivery can repeat

**Accepted.** Redis/BullMQ transports run IDs. PostgreSQL stores the immutable version, lease and checkpoints. Database ownership checks tolerate duplicate jobs and stale workers. Delivery retry, attempt retry, failed-node retry, rerun and lease recovery have different identities and safety policies. See [operation table](ARCHITECTURE.md#state-delivery-and-recovery). Avoid promising exactly-once side effects. A future integration must address idempotency and uncertain completion before automatic replay. In-process mode provides the same durable model without the broker for simpler environments.

## D06 · Separate previews from published execution

**Accepted.** Test runs use a rollback-only transaction and a separate handler allowlist. Published runs persist, even during broker outages. Keep editor previews separate from durable history in the session reducer. The transaction cannot retract network traffic. New external nodes must default to excluded or use a safe stub in preview.

## D07 · Single workspace with environment-specific access

**Accepted.** Trusted loopback development stays open. Production requires caller tokens with optional read-only access. Web Basic authentication forwards the caller's identity using a Bearer token. Never install a shared privileged fallback in the web client. Current membership tables are scaffolding. A future multi-user design must scope every read, write, credential, execution, background action and telemetry query. See [guard](../apps/api/src/common/guards/access.guard.ts) and [proxy](../apps/web/proxy.ts).

## D08 · Native user diagnostics, internal operations dashboards

**Accepted.** Keep operational collection enabled in both modes. The playground checks run access before querying private Loki and Tempo endpoints server-side. Production users get scoped events and traces without Grafana links. Admins and trusted developers use separately authenticated Grafana. Local dashboard shortcuts remain useful for debugging. This supersedes the earlier universal Grafana proxy approach in `dabc963`. See `3da2cea` and [telemetry reader](../apps/web/features/executions/telemetry.ts).

## D09 · Explicit, restricted expressions

**Accepted for v1.** Use optional `valueMode` on three nodes and default to fixed to preserve older graphs. Only expressions explicitly opted into the restricted grammar are resolved. Stable node IDs survive label edits. The browser offers suggestions and syntax checks. Runtime evaluation uses actual incoming JSON, the execution ID and isolated completed ancestor values. No arbitrary JS, implicit evaluation of data, server globals or secrets. A possible isolate-based engine is exploratory and would need a separate security review and versioned compatibility plan. See [expression guide](../packages/expressions/README.md) and PR #5.

## D10 · Operational scope

**Accepted project direction.** Rootless Podman is the normal local workflow. Keep Compose usable under Docker for CI. Preserve named volumes and back up before database changes. Rebuild on source changes and use access-mode scripts for configuration-only switches. New scaling infrastructure, search engines and broad caching were explicitly deferred. Preserve existing worker reliability features. The [scaling notes](../apps/api/docs/scaling.md) and [node search proposal](../apps/api/docs/node-search.md) are plans.

## D11 · Workflow library and creation

Use shadcn/ui primitives in `@workflow/ui` with Material Design 3 styling in the web app. Scope Tailwind utilities to the new UI and omit its global reset to preserve canvas styles. Keep library filtering client-side while the API returns only names and IDs. Give every new workflow its own browser draft so the existing scratch workflow stays recoverable. Explicit Save remains the first server write.
