# Development roadmap

Baseline `c1c821f`. The original restructuring and initial expressions package are merged. See [progress](PROGRESS.md) for existing functionality and [decisions](DECISIONS.md) for constraints. This is a prioritized proposal, not an instruction to build every package or start a deployment. No next implementation has been assigned. Follow the next user request first.

## 1. Evaluate further expression editing needs

Quoted delimiters, reference insertion, live previews, field autocomplete and mapping from recorded outputs are [implemented](PROGRESS.md).

**Open design question.** A local planning note proposed a sandboxed V8 isolate for backend expressions and asked whether browser evaluation needs a different implementation. There is no VM, engine selector or arbitrary JavaScript mode in this checkout. First establish use cases the current grammar cannot serve. Compare extending the parser with a separate isolated runtime. Define restricted capabilities, resource limits, cancellation, deterministic inputs, a versioned syntax, auditability and browser/server parity. Require a compatibility suite for existing workflows before changing evaluation. Do not infer safety from the word sandbox. Browser preview can use the existing evaluator on explicit samples or request a server preview.

## 2. Extend external integrations

[Credential management](../packages/credentials/README.md) and [HTTP Request](../packages/nodes/readme.md#http-request) are implemented.

1. **External delivery.** Add provider-specific idempotency support before permitting external retries. Review operator controls and outbound network restrictions before expanding dynamic request settings. Extract a shared client when another handler needs it.
2. **Versioning.** Before changing existing node behavior incompatibly, persist a node implementation version and resolve old handlers. Add migration and replay fixtures. Provide a migration path for existing published graphs.

## 3. Extend trigger operations

[Webhook activation and delivery](../packages/triggers/README.md) are implemented. Next steps include provider-specific signature verification, ingress rate controls and a retention policy for deduplication records. Keep raw payloads and secrets out of operational telemetry.

[Scheduling](SCHEDULE_TRIGGER.md) is implemented. Consider configurable overlap and missed-run policies, scheduler health monitoring and occurrence retention.

## 4. Identity, access and operations

- Introduce real user sessions and workspace membership enforcement before shared deployments. Coordinate potential `@workflow/auth` and audit functionality with access guards, web proxy, credential resolution, run history and telemetry. Add cross-workspace denial tests and user-scoped browser drafts.
- Evaluate a transactional outbox or safe reconciliation for unconfirmed queued rows. Define run/attempt retention, backup restoration, archive policy and recovery guidance before adding destructive UI operations. Include retention effects on retry checkpoints.
- Consider import/export and templates with version checks, safe credential references and graph validation. [Switch](SWITCH.md) is implemented. [Loop Over Items](LOOP_OVER_ITEMS.md) supports local steps. Before supporting per-item subgraphs, define item-level retries, idempotency for external calls and nested execution history. [Join](JOIN.md) and [Append Collections](../packages/items/README.md#try-append-collections) are available. Consider composite join keys if workflows require matching multiple fields. Consider custom branch ordering with copy/paste ID remapping. Durable waits need persisted resumption, and loops must not silently relax the DAG invariant.

## 5. Durable Wait

Keep Wait on a separate branch after [the four transformation nodes](TRANSFORMATIONS.md). Define FSM transitions, persisted resume times, scheduler dispatch, worker lease release, cancellation and recovery tests before enabling suspension.

## 6. Longer-term extensions

Consider a node SDK, binary storage, reusable testing utilities and AI provider abstractions when concrete integrations need them. Reuse the shared node registry and shared contracts. AI agents remain optional nodes. Defer new scale-oriented caching, distributed search and infrastructure changes unless explicitly reprioritized.

For each phase, document the decision and compatibility impact, keep the implementation reviewable, verify it using [the matrix](PROJECT_CONTEXT.md#verification-matrix) and refresh the handoff with the exact point reached. Do not mark a proposal complete solely because a package directory exists.
