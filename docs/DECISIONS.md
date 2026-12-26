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

**Accepted.** Test runs use a rollback-only transaction and a separate handler allowlist. Published runs persist, even during broker outages. Keep editor previews separate from durable history. The transaction cannot retract network traffic. New external nodes must default to excluded or use a safe stub in preview.

## D07 · Single workspace with environment-specific access

**Accepted.** Trusted loopback development stays open. Production requires caller tokens with optional read-only access. Web Basic authentication forwards the caller's identity using a Bearer token. Never install a shared privileged fallback in the web client. Current membership tables are scaffolding. A future multi-user design must scope every read, write, credential, execution, background action and telemetry query. See [guard](../apps/api/src/common/guards/access.guard.ts) and [proxy](../apps/web/proxy.ts).

## D08 · Native user diagnostics, internal operations dashboards

**Accepted.** Keep operational collection enabled in both modes. The builder verifies workflow and run access on the server before querying private Loki or Tempo. Return only selected log and span metadata to keep operational dashboards private. Label saved events as a fallback because telemetry collection is asynchronous and retention is limited. Filter individual spans because a propagated trace can cover multiple runs. Derive per-run metrics from persisted timestamps to keep Prometheus labels bounded and preserve timings after telemetry expires.

## D09 · Explicit, restricted expressions

**Accepted for v1.** Use optional `valueMode` on three nodes and default to fixed to preserve older graphs. Only expressions explicitly opted into the restricted grammar are resolved. Stable node IDs survive label edits. The browser offers suggestions and syntax checks. Runtime evaluation uses actual incoming JSON, the execution ID and isolated completed ancestor values. No arbitrary JS, implicit evaluation of data, server globals or secrets. A possible isolate-based engine is exploratory and would need a separate security review and versioned compatibility plan. See [expression guide](../packages/expressions/README.md) and PR #5.

## D10 · Operational scope

**Accepted project direction.** Rootless Podman is the normal local workflow. Keep Compose usable under Docker for CI. Preserve named volumes and back up before database changes. Rebuild on source changes and use access-mode scripts for configuration-only switches. New scaling infrastructure, search engines and broad caching were explicitly deferred. Preserve existing worker reliability features. The [scaling notes](../apps/api/docs/scaling.md) and [node search proposal](../apps/api/docs/node-search.md) are plans.

## D11 · Fresh frontend foundation

Start again in the existing Next.js workspace. Use the shared [UI kit](../packages/ui/README.md) for components and theme tokens. Preserve the production authentication proxy and container health endpoint. Workflow-specific client features and their direct dependencies were removed so future screens can be developed independently of the previous editor.

## D12 · Separate draft testing from published execution

Keep Test available for temporary previews. Enable Run only for a clean published version so edits cannot silently execute an older graph. Use the workflow revision for save and publish, the immutable version ID for execution and the persisted run ID for delivery retries. This keeps the existing worker and queue responsible for durable execution and prevents a delivery retry from creating a second run.

## D13 · Client query state and server HTTP transport

TanStack Query owns browser request state, deduplication, pagination and polling. A QueryClient belongs to one mounted provider so server renders cannot share user data. The NestJS transport uses Axios with the fetch adapter inside Next.js server actions. This keeps fixed routes, per-request authorization, blocked redirects and uncached HTTP reads. Loki and Tempo keep their separate server transport so workflow credentials stay isolated. Writes do not retry automatically because a missing response can follow a successful dispatch.

## D14 · Scope Zustand to the open editor

Each keyed workflow workspace creates its own vanilla Zustand store. This keeps drafts isolated and lets the inspector and canvas update selection, edges and nodes together. Components use selectors for shared state. Local input and panel interactions can stay in React. Keep the existing explicit draft serializer so saving a browser copy excludes UI state and request data.

## Keep canvas annotations on the workflow version · 2026-12-20

Notes and groups share the draft revision and publication boundary. Store them separately from executable nodes and edges so workers never interpret note text or group membership. Group bounds derive from member positions, keeping existing coordinates and graph algorithms intact.

## Suggest references from graph structure · 2026-12-20

The editor derives suggestions from connected ancestors and inserts stable IDs. This works before a first run and avoids copying historical payloads into the draft. Availability still depends on branch execution. Quoted delimiters are handled in the shared parser so validation and worker evaluation agree.

## Keep expression preview data in workspace memory · 2026-12-20

Editing a graph clears execution badges. Preserve the last test and one explicitly selected history snapshot independently so expressions remain editable against known data. Use the current ancestor allowlist and the recorded execution ID. Never run handlers, dispatch jobs or persist trial input on keystrokes. An unavailable branch reports missing data instead of falling back to another run.

## Derive field completions from the selected preview · 2026-12-20

Reuse the preview source and ancestor list so suggestions reflect the same data as evaluation. The expressions package resolves the parent path, inspects own data properties and validates candidate paths. The browser handles caret placement and keyboard interaction. Suggestions contain keys and types without payload values. No schema inference service or persistent field index is required.

## Map recorded fields as references · 2026-12-20

Use the same field iterator for mapping and autocomplete. The mapper pages one level at a time and offers only connected nodes with a recorded single output. A drag transfers an opaque marker. The active editor holds the path and checks the snapshot identity before inserting. This keeps output data out of drag payloads and allows future runs to resolve their own values.

## 2026-12-20 · Workspace credentials

Keep only static identifiers in future credential-aware node configurations. Workflows retain the reference across secret replacements and resolve the current active value at use time. This lets operators rotate a secret without changing published graphs. Replays can therefore use different authentication material. Revocation blocks future lookups, including retries.

The [vault](../packages/credentials/README.md) binds ciphertext to its workspace and revision. The API returns explicit metadata and applies the existing read/write policy. Trusted handlers must derive access from the published node and current lease. No preview path receives plaintext. The resolver cannot prevent a handler from leaking data, so destination and output controls must precede the first external integration.

## HTTP requests require explicit approval · 2026-12-21

The operator approves exact method, endpoint and credential combinations. Workflow authors can map JSON data into the body. They cannot compute a destination, override authentication headers or follow a redirect. This limits where a stored credential can be sent. Approval is checked at publication and execution so that removal also affects existing versions. Only the worker or leased in-process runner resolves a secret.

The default result stores only status. Operators explicitly opt into JSON persistence per endpoint. No temporary preview, failed HTTP node retry or interrupted attempt replay is allowed because the remote action may have succeeded before the worker lost its response. Full reruns are still deliberate new executions and can repeat effects.

## Webhook activation and delivery · 2026-12-21

One stable endpoint per workflow points to an explicitly activated published version. Editing or publishing cannot silently redirect senders to a newer graph. Temporary listeners capture one sample for a saved revision, expire after five minutes and never dispatch work. An inbound credential is a distinct vault kind so webhook senders cannot reuse a platform token or outgoing HTTP key.

The workflow lock serializes activation, version edits and deliveries. A unique event ID and the queued run commit together before dispatch. Concurrent redelivery returns the original run. The first request's selected headers are preserved. Queue publication remains separate and can be retried on duplicate delivery. Manual reruns remain explicit new executions.

## Separate schedule admission from execution · 2026-12-21

A standalone Bun process uses the API image and [trigger service](../packages/triggers/src/schedules.ts). PostgreSQL owns activation and occurrence identity so restarts preserve deadlines. A single transaction records the run and next time. Pending dispatch is retried by run ID. One overdue occurrence is admitted per schedule after downtime to bound repeated external actions. Manual and webhook workflows retain their existing execution paths. See [rollback](database/README.md).

## Use stable output identifiers for editable routes · 2026-12-21

[Switch](SWITCH.md) resolves output descriptors from the node's config. Labels and indices change during normal editing, so edges and attempts use stable IDs. The existing string settings and source port columns support this without a migration. Published Condition graphs retain `yes` and `no`. History reads labels from the executed version. An all-match Switch emits on each matching ID and the existing engine resolves inactive paths. Before rolling back to an older worker, drain runs using the new kind and prevent new submissions of those versions.

## Keep collections explicit on existing ports · 2026-12-21

[Split Out](../packages/items/README.md) emits a single collection with original indexes and a count. An active empty collection differs from a skipped port. This preserves the engine's node-level checkpoints and avoids multiplying external calls or changing existing array-valued fields. Per-item execution needs a separate retry and side-effect design. Before rollback, stop submissions and drain versions containing Split Out.

## Share comparisons and scope item references to Filter · 2026-12-21

[Filter](../packages/conditions/README.md) compiles one predicate per execution. It reuses the restricted expression path parser for item references and keeps existing expression roots unchanged elsewhere. Condition retains its numeric input errors and Switch retains fallback behavior. Filter emits one collection, including when empty, so no additional external calls occur. History derives counts from existing attempts. Drain runs using Filter before reverting to earlier workers.

## Separate source identity from collection order · 2026-12-21

[Sort](../packages/items/README.md#sort-contract) changes array positions while keeping original item indexes. Collection validation now enforces unique, bounded indexes in any order so a downstream Filter can consume sorted output. Stable ties preserve earlier ordering decisions. Text uses locale-independent comparison and dates use the shared parser for browser and worker consistency. Reverting requires draining runs using Sort and preventing submissions of affected versions because older workers require increasing indexes.

## Limit follows the current collection order · 2026-12-21

[Limit](../packages/items/README.md#try-limit) slices the current sequence, preserving source identity and relative order even when taking the last items. Zero emits an active empty collection so downstream behavior stays consistent with Filter. History derives counts from persisted attempts. No migration is needed. Drain runs using Limit before reverting to an earlier worker.

## Compare duplicates within one collection · 2026-12-21

[Remove Duplicates](../packages/items/README.md#try-remove-duplicates) compares JSON values with recursive object key ordering so PostgreSQL JSONB round trips cannot alter equality. Missing comparison fields retain incomplete records individually. Explicit null values participate in equality. First and last use incoming order so an upstream Sort can control priority. No cross-run state, migration or external effect is required. Drain affected versions before rolling back workers.

## Aggregate creates new summary items · 2026-12-21

A summary can represent many rows, so [Aggregate](../packages/items/README.md#aggregate-contract) starts new indexes in first-seen group order. This preserves the collection contract for Sort, Filter and Limit. An ungrouped empty input yields a single summary to expose zero counts. Grouped empty input has no keys and emits an empty collection. History reports input and output counts independently of exclusion counts. No schema change is needed. Drain versions containing Aggregate before reverting to older workers.

## Loop checkpoints belong to the run · 2026-12-21

[Loop Over Items](LOOP_OVER_ITEMS.md) keeps ordered, deterministic steps inside one node to preserve DAG scheduling and safe replay. A run can change worker and attempt while keeping completed batches. Keying checkpoints by run, node and batch prevents duplicate pages across attempts. Storing the producing attempt separately preserves provenance. New runs have independent checkpoints. External operations need a separate recovery and idempotency design.

## Append Collections preserves all active rows · 2026-12-21

The existing Merge handler overwrites matching object keys, including collection envelopes. A separate [Append Collections](../packages/items/README.md#append-contract) node preserves published Merge behavior. Persistence can reorder wires, so Append orders branches by stable source ID and exposes both directions. Different branches can reuse the same index. Consecutive output indexes keep downstream collection references unambiguous. No migration is required.

## Named inputs and Join · 2026-12-21

[Named inputs](../packages/node-definitions/readme.md#input-ports) give the two sides of a Join stable identities across edits, publication and recovery. Existing edges default to `in`. PostgreSQL already keys edges by both port IDs and the engine already routes target ports. No schema or published graph rewrite is needed. Keep both Join inputs required for publication and treat skipped branches as empty at execution. The [hash join](JOIN.md) counts matches by group size and limits emitted rows to bound duplicate expansion.

## Deterministic field transformations · 2026-12-21

Text and Date & Time explicitly select one object or a collection to avoid mistaking business objects containing `count` and `items` for collection envelopes. UTC and explicit source dates make results reproducible on workers and in browsers. Group By keeps original records in arrays so Flatten can expand them later. Wait requires independent persistence and scheduling work.

## 2026-12-21 · Suspend the run at a durable Wait

The existing sequential scheduler makes a whole-run pause safe between attempts. PostgreSQL owns the deadline so a lost queue message or restarted process cannot erase it. The worker rechecks eligibility under lock and restores committed outputs on the same version. A normal wake consumes no crash recovery budget. The [Wait guide](WAIT.md) explains lease loss, preview behavior and timing limits.

## 2026-12-21 · Retry before routing errors

A retry delay uses the durable waiting state so the worker can release its slot. Only explicitly eligible local operations opt into automatic retries. An external request may already have produced a side effect. Handled errors produce a sanitized, reusable output checkpoint. Only an intentional Stop and Error can expose a matching author-configured message. This keeps arbitrary handler exceptions out of execution history. See [the policy contract](../packages/errors/README.md).

## 2026-12-21 · Pin one error handler per source

Failure and handler admission share a transaction to remove the gap between recording failure and dispatch. The scheduler can recover queued handler runs using their unique source reference. The failure payload omits raw data and free-form messages. Error Trigger versions never recursively raise handler runs. See [Error Trigger](ERROR_TRIGGER.md).

## 2026-12-21 · Return committed responses at authenticated ingress

Keep socket ownership in the API. The response node computes a JSON result, which the normal attempt checkpoint persists. Only the authenticated live caller can receive that result through webhook delivery. A bounded wait outside the admission transaction avoids holding database locks while workers run. Existing graphs retain immediate acknowledgement. See [response limits](WEBHOOK_TRIGGER.md#respond-to-webhook).

## 2026-12-22 · Keep preview fixtures local and reuse the draft write path

Pins live in editor memory and clear on reload. They never replace production inputs or enter a published graph. Isolated tests send the selected fixture to the preview endpoint only on request. Version history adds read routes. Restoration uses the existing revision-checked draft save, preserving the current name and keeping published versions immutable. Replacing an unpublished draft requires explicit confirmation because it has no independent undo history. No database changes are required.

## 2026-12-22 · Separate workspace preferences, recovery and execution records

Folders, tags, favorites and recently opened IDs are browser-local preferences. Opt-in tab recovery stores draft graph edits keyed by source or workflow revision in session storage. It excludes execution records and preview pins. This avoids writing incomplete edits to shared drafts. Users must still explicitly save. A rename updates workflow metadata under a revision lock and leaves published graphs unchanged. Duplication uses draft creation and carries the graph's existing credential references within the workspace.

Execution playback reads stored attempts and the historical version. It never dispatches a handler. The timeline orders attempt starts and is independent of worker scheduling. The feed only requests summary fields. Run payloads load when the inspector opens.

## 2026-12-22 · Debug holds

POST /playground/versions/:id/debug accepts a unique breakpoints array of 1–40 published node keys excluding Wait. These are real runs with normal side effects. The worker stores the run's remaining keys in workflow_runs.breakpoints, releases the lease via suspend before opening an attempt and uses a reserved year-9999 deadline to keep the existing scheduler and wait constraints. Clients should display wait.breakpoint instead of that date. POST /playground/runs/:id/continue with nodeKey atomically consumes that key and makes the wait due. Stale or repeated requests and timer waits return 409. The scheduler delivers and the worker restores completed attempts through the normal FSM. Cancel or drain debug runs before migration rollback. Deploy the migration and updated workers before enabling debug requests.

Pinned data stays in editor memory. Preview can start after a pinned default output on a single-input path. This substitutes a temporary manual trigger and retains the preview handler allowlist. Pins never alter real worker runs.

## 2026-12-23 · Execution debugger and workspace

- Persist the step request with the run so a worker change or a suspended operation cannot lose the user's intent. Reuse the existing hold and release transaction. Watch expressions use recorded data and do not run nodes.
- Keep credential checks explicit. A real GET can cause external effects and creates a published workflow and run. Reuse the worker and configured target restrictions. A rotation reminder cannot establish actual provider expiry.
- Share portable templates within the workspace. Strip credential bindings and workflow-specific error references, and require replacement bindings. Literal fields still require review.
- Keep UI preferences in this browser. The history window filters the view. It grants no permission to delete execution data.

## 2026-12-23 · Inspection, conditional suspension and notifications

- Keep node form metadata in the public node definitions. Use a shared web renderer for common properties and retain dedicated editors for complex collections. Runtime validation remains authoritative.
- Store test fixtures and pins in editor memory. Loading and editing data never changes a published graph. Worker runs use real inputs and credentials. Named views, bookmarks and collapsed groups stay local to the canvas.
- Evaluate debug conditions at scheduling time. Hold only unhandled failures after retries. A distinct failure acknowledgement protects a hold from an earlier Continue request for the same node. Apply the database migration before updating the worker, API and web together.
- Build the inbox from stored run history and current dependency and credential metadata. Keep at most 1,000 read identifiers in this browser. This avoids persisting payloads or inventing a shared user identity.
- Keep the 40-node contract. Larger synthetic graphs measure React Flow rendering separately from API validation and worker execution.

## 2026-12-26 · Frontend ownership

Keep URL handling in Next.js and feature state close to its screen. This lets the builder evolve while preserving links to saved workflows and executions. Shared inspection and expression editing take caller-supplied data so they can be reused without depending on the builder store or authenticated HTTP client. Keep graph-specific node forms in the builder. [Import checks](../scripts/web-boundaries.mjs) guard these boundaries alongside workspace rules.
