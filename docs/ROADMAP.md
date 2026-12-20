# Development roadmap

Baseline `a32f760`. The original restructuring and initial expressions package are merged. See [progress](PROGRESS.md) for existing functionality and [decisions](DECISIONS.md) for constraints. This is a prioritized proposal, not an instruction to build every package or start a deployment. No next implementation has been assigned. Follow the next user request first.

## 1. Evaluate further expression editing needs

Quoted delimiters and reference insertion are [implemented](PROGRESS.md). A potential follow-up is a typed value preview from explicit sample data. Keep previews local and distinguish unavailable branch outputs from invalid paths.

**Open design question.** A local planning note proposed a sandboxed V8 isolate for backend expressions and asked whether browser evaluation needs a different implementation. There is no VM, engine selector or arbitrary JavaScript mode in this checkout. First establish use cases the current grammar cannot serve. Compare extending the parser with a separate isolated runtime. Define restricted capabilities, resource limits, cancellation, deterministic inputs, a versioned syntax, auditability and browser/server parity. Require a compatibility suite for existing workflows before changing evaluation. Do not infer safety from the word sandbox. Browser preview can use the existing evaluator on explicit samples or request a server preview.

## 2. Make external integrations possible

This was the next proposed platform milestone after expressions. Package names below are candidates, not existing imports.

1. **Credentials.** Define the workflow-to-credential reference and authorization policy first. Design server-only `@workflow/credentials` with encrypted storage, key rotation, workspace scope, redacted responses and controlled worker resolution. Keep raw secrets out of node config, browser storage, logs, traces and history. Test denied scope, revoked credentials and rotation. Do not expose shared integrations to multiple tenants before access isolation.
2. **HTTP actions.** Establish an outbound request policy, timeout and abort propagation, destination restrictions, response size bounds, payload redaction and idempotency rules. Extract `@workflow/http-client` when shared use warrants it. Implement the HTTP Request definition and handler through [the node checklist](development/README.md#adding-a-node). Use local fixture servers. Explicitly decide preview, manual retry and crash replay behavior.
3. **Versioning.** Before changing existing node behavior incompatibly, persist a node implementation version and resolve old handlers. Add migration and replay fixtures. Provide a migration path for existing published graphs.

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
