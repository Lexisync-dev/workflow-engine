# Development roadmap

Baseline `c1c821f`. The original restructuring and initial expressions package are merged. See [progress](PROGRESS.md) for existing functionality and [decisions](DECISIONS.md) for constraints. This is a prioritized proposal, not an instruction to build every package or start a deployment. No next implementation has been assigned. Follow the next user request first.

## 1. Evaluate further expression editing needs

Quoted delimiters, reference insertion, live previews, field autocomplete and mapping from recorded outputs are [implemented](PROGRESS.md).

**Open design question.** A local planning note proposed a sandboxed V8 isolate for backend expressions and asked whether browser evaluation needs a different implementation. There is no VM, engine selector or arbitrary JavaScript mode in this checkout. First establish use cases the current grammar cannot serve. Compare extending the parser with a separate isolated runtime. Define restricted capabilities, resource limits, cancellation, deterministic inputs, a versioned syntax, auditability and browser/server parity. Require a compatibility suite for existing workflows before changing evaluation. Do not infer safety from the word sandbox. Browser preview can use the existing evaluator on explicit samples or request a server preview.

## 2. Extend external integrations

[Credential management](../packages/credentials/README.md) and [HTTP Request](../packages/nodes/readme.md#http-request) are implemented.

1. **External delivery.** Add provider-specific idempotency support before permitting external retries. Review operator controls and outbound network restrictions before expanding dynamic request settings. Extract a shared client when another handler needs it.
2. **Versioning.** Before changing existing node behavior incompatibly, persist a node implementation version and resolve old handlers. Add migration and replay fixtures. Provide a migration path for existing published graphs.

## 3. Trigger workflows automatically

- Design activation separately from publication. Add webhook verification, event deduplication and input limits, then scheduled execution with time zones, missed-run policy and duplicate prevention. Extract triggers and scheduler packages only for shared responsibilities.
- Current assumptions to revisit together include the single manual root, trigger validation, editor connection rules, input reconstruction, rerun overrides, worker registry and trigger tests. Persist a stable event identity before dispatch.
- Verify deactivate/reactivate, duplicate delivery, restart, version selection and time-zone boundaries. Keep the existing manual trigger and published histories usable.

## 4. Identity, access and operations

- Introduce real user sessions and workspace membership enforcement before shared deployments. Coordinate potential `@workflow/auth` and audit functionality with access guards, web proxy, credential resolution, run history and telemetry. Add cross-workspace denial tests and user-scoped browser drafts.
- Evaluate a transactional outbox or safe reconciliation for unconfirmed queued rows. Define run/attempt retention, backup restoration, archive policy and recovery guidance before adding destructive UI operations. Include retention effects on retry checkpoints.
- Consider import/export and templates with version checks, safe credential references and graph validation. Add switch, wait or loop behavior only with explicit scheduling semantics. Durable waits need persisted resumption, and loops must not silently relax the DAG invariant.

## 5. Longer-term extensions

Consider a node SDK, binary storage, reusable testing utilities and AI provider abstractions when concrete integrations need them. Reuse the current six-node registry and shared contracts. AI agents remain optional nodes. Defer new scale-oriented caching, distributed search and infrastructure changes unless explicitly reprioritized.

For each phase, document the decision and compatibility impact, keep the implementation reviewable, verify it using [the matrix](PROJECT_CONTEXT.md#verification-matrix) and refresh the handoff with the exact point reached. Do not mark a proposal complete solely because a package directory exists.
