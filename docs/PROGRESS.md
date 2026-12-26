# Implementation progress

Last reviewed 2026-12-26 through `bc5dbc2`. [Handoff](HANDOFF.md) gives the exact stopping point. [Roadmap](ROADMAP.md) tracks future work. Commit IDs below are local Git evidence. Use `git show --stat <id>` to follow a milestone.

## Frontend architecture · Phase 36.5 · 2026-12-26

- Audited dependencies (0eeefe1), separated route entry points from screens (f857414) and split the builder by responsibility (edc8250).
- Separated server actions, query resources and editor stores (9610816). Extracted the data viewer (83463c4) and expression editor (ef78bc0).
- Consolidated page headers and design tokens (1c23188). Added import rules and browser coverage for mapping, discarding and applying expression edits (bc5dbc2).

See [frontend ownership](FRONTEND_ARCHITECTURE.md) for current paths.

## Workspace phases 27–36 · 2026-12-26

| Phase | Revision | Implemented scope                                                                                                                                                         |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 27    | 7d274a6  | Reusable data inspector with item navigation, path and value search, virtual fields, raw view, copy actions and input/output differences                                  |
| 28    | f505730  | Drag or insert nested sample, recorded input and upstream output references in expression fields                                                                          |
| 29    | 446d217  | Shared scalar breakpoint condition, durable terminal failure holds, canvas follow, multiple watches and variable-speed playback. Legacy migration test updated in e5aa4c9 |
| 30    | 8af4ee3  | Named input and output fixtures, pin indicators, clearing all pins and HTTP worker run confirmation                                                                       |
| 31    | 9d3fb03  | Problems grouped by node, navigation, reachability and credential warnings, publication review                                                                            |
| 32    | 2cfc71a  | Search, minimap, local bookmarks, collapsible groups, neighbor focus, partial selection, right-angle routing and fullscreen                                               |
| 33    | 3c2679f  | Node property metadata and reusable renderer with visibility rules, expressions, numeric fields and custom editor slots                                                   |
| 34    | 07d95f1  | Workspace dependency view with latest and active workflow references, broken bindings and impact filters                                                                  |
| 35    | 01314fc  | Run notifications with execution inspection, rotation reminders, broken references and browser-local read status                                                          |
| 36    | a506d35  | Deferred field filtering, focused store subscriptions, accessible controls, settings hydration fix, isolated Chromium tests and CI wiring                                 |

## Workspace phases 19–26 · 2026-12-23

| Phase | Revision | Implemented scope                                                                                                                                        |
| ----- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19    | 1c0676a  | Canvas breakpoints, durable Step over and Continue, paused attempts and expression watch                                                                 |
| 20    | 259595b  | Activation sheet, schedule preview, trigger endpoints and recent accepted deliveries                                                                     |
| 21    | 71c83a9  | Credential search, usage, revocation warnings, rotation reminders and explicit worker GET checks                                                         |
| 22    | edc6661  | Native analytics for UTC ranges, outcomes, duration, workflows and node types                                                                            |
| 23    | d01e7f7  | Expanded CodeMirror expression editor, mapping, live preview and upper, lower, trim and length functions                                                 |
| 24    | 73339cc  | Workspace template snapshots, search, configuration and credential replacement                                                                           |
| 25    | 29ada93  | Browser preferences for theme, timestamps, autosave, shortcuts, history window and notifications                                                         |
| 26    | 94f7eae  | Virtual history above 60 rows, viewport rendering above 24 nodes, responsive fixes, skip link, loading and error states and isolated Playwright coverage |

## Workspace phases 12–18 · 2026-12-22

- **12 · Execution comparison** — In Executions choose Compare on two completed runs of the same workflow. Inspect both recorded graphs and changes between publications. Nodes match by ID. Paths, inputs, errors, output attempts and retry counts are compared. Timing alone does not mark data changed. Each node lists at most 50 changed paths, with full recorded JSON alongside.
- **13 · Transfer** — Export JSON from the library row menu. Import workflow/v1 files up to 900,000 bytes as new unpublished drafts. Credential bindings become placeholders. Choose compatible active credentials and reconnect Error Trigger sources. Configuration literals, notes and sample data remain in exports. Review before sharing.
- **14 · Templates** — /templates offers project cost, order routing and fulfillment. Test a sample via rollback preview or create an independent draft.
- **15 · Organization** — Folder, tags and favorite use [shared organization](database/README.md). Old browser preferences are a fallback until the first organization write. Recently opened stays local.
- **16 · Debugging** — [Durable holds](DECISIONS.md) apply to real published runs from the workflow menu. Continue in Results, History or Executions. For a partial preview, pin a default output, choose pinned data and its source in a downstream node editor, then Test through node. Only single-input paths with preview-safe handlers are supported.
- **17 · Autosave** — Save once, then enable server autosave in the workflow menu per open editor. After 1.6 seconds of inactivity it submits saveable edits with a revision check. Writes pause during active runs. A failed save stops autosave and leaves edits available for Save as new draft. No automatic merging or publishing. Tab recovery is separate.
- **18 · Commands** — Ctrl+K or Cmd+K opens search in the workspace and builder. Search workflows and destinations, focus or add nodes, open execution views, save or configure a debug run.

## Workspace phases 8–11 · 2026-12-22

- **Workflow management** — [shared navigation](../apps/web/components/layout/WorkspaceShell.tsx), searchable list and grid, draft and active trigger versions, revision-checked rename, duplication as an unpublished draft and browser-local organization.
- **Execution center** — [/executions](../apps/web/features/executions/Executions.tsx) polls every five seconds, filters by workflow, status and local date, and shows statistics for loaded rows. Inspect runs and use existing cancel, retry and rerun flows.
- **Debugging** — [playback](../apps/web/features/executions/Playback.tsx) follows recorded attempts in start order on the published graph. Navigate attempts and failures and inspect data without running handlers.
- **Lifecycle** — [version comparison](../apps/web/features/versions/version-diff.ts) identifies changed fields without printing configuration values. Review publication against the last published version. Opt into tab recovery from the builder workflow menu. Recovered edits enter undo history.
- **Editor baseline** — `c1e8246` adds preview through a selected node for supported manual-trigger paths, plus isolated node output pinning.

## Node editor, library and versions · 2026-12-22

Double-click a node or expand the inspector to open [Input, Parameters and Output](../apps/web/features/workflow-builder/inspector/NodeEditor.tsx). Desktop panels resize and compact screens use tabs. Edits update the same draft. Inspect samples, upstream outputs and recorded ports in Schema, Table or JSON. Choose a test or use a history run for previews. Map fields into expressions and pin output in editor memory. Isolated tests use the [local node allowlist](../apps/web/features/workflow-builder/inspector/node-test.ts) and the existing rollback preview. Full workflow context and external actions remain outside isolated tests.

The [library](../apps/web/features/workflows/WorkflowLibrary.tsx) searches saved workflows and links to the local draft, new workflow, starter, credentials and version history. Versions lists the current draft and publications. Restore as draft copies a published graph and annotations with confirmation and a revision check. History tracks publications and one mutable draft. Individual draft saves have no separate snapshots.

## Canvas interactions · 2026-12-22

Canvas controls group editing actions and offer 25–200% zoom presets, selection focus and workflow fit. Canvas menus share the palette categories and show the endpoints of the connection being edited. The connection preview distinguishes pending, valid and invalid targets. The multi-selection toolbar shows a count, focus and clear actions. Escape clears selected nodes and edges without editing the draft or adding undo history.

## Execution panel · 2026-12-22

Results (`66ce9c3`) and History (`702100b`) share compact status indicators and explicit JSON copy controls. Logs (`9722366`) filter the loaded entries by severity and text, including fallback history events. Traces (`f12d7cf`) align span start and end offsets and highlight failures. Metrics shows the queue and execution portions of elapsed time separately from per-node durations. Sorting by label or attempt count preserves the scale relative to the longest node.

## Node inspector · 2026-12-22

The editable node header stays visible while fields scroll. Configuration opens by default when switching nodes. Supported nodes show their failure policy and configured retry count even with error handling collapsed. Validation remains visible above the collapsible sections. Empty and multi-selection views explain the available actions.

## Builder toolbar and node palette · 2026-12-22

The responsive toolbar groups panel controls and keeps the run and cancel button stable. Search matches names, descriptions and categories even when sections are collapsed. The palette stores only favorite node kinds and up to three distinct recent additions under `workflow:palette:v1` in local storage. Favorites take precedence over recent rows. Failed insertions and undo or redo leave recents unchanged.

## Respond to Webhook · 2026-12-21

[Respond to Webhook](WEBHOOK_TRIGGER.md#respond-to-webhook) returns fixed or expression-based JSON, a validated status and restricted headers. A live worker check verified two matching responses for one execution.

## Error Trigger · 2026-12-21

[Error Trigger](ERROR_TRIGGER.md) adds explicit activation, atomic handler admission, unique failed-run lineage, restart-safe dispatch and recursion prevention. A real worker and scheduler completed a queued handler after a worker restart on temporary services.

## Error handling · 2026-12-21

[Stop and Error, node failure routing and bounded retries](../packages/errors/README.md) are implemented on `workflow-error-handling`. The worker reuses persisted waits for retry backoff. External requests support error routing only. The initial milestone was committed as `60be4bf`.

## Durable Wait · 2026-12-21

[Wait](WAIT.md) suspends published executions for a duration or until an absolute deadline. The scheduler or local runner resumes the same run from saved outputs. The builder shows the active Wait, deadline and cancellation controls. A live worker restart with disposable services verified recovery after the deadline.

## Transformation nodes · 2026-12-21

[Group By, Flatten, Date & Time and Text](TRANSFORMATIONS.md) share validation and local transformations between the inspector and executor. Collection transformations report input and output counts. No new services or migrations.

## Join and named input ports · 2026-12-21

[Join](JOIN.md) supports inner, left, right, full outer and left anti joins. Named ports survive draft, copy, insertion, save, preview and leased execution. The inspector supports per-side fields, conflict handling, row limits and sample or recorded previews. History reports pair and unmatched counts. No migration.

## Append Collections · 2026-12-21

[Append Collections](../packages/items/README.md#try-append-collections) accepts multiple incoming wires, keeps duplicates and shows branch order, sample or recorded output and execution counts. The builder previews shared upstream collection nodes once per evaluation. No schema change.

## Loop Over Items · 2026-12-21

[Loop Over Items](LOOP_OVER_ITEMS.md) supports ordered local steps, live preview, sequential batches, durable worker recovery and History progress. A single combined result flows downstream. Per-item subgraphs remain open.

## Aggregate · 2026-12-21

[Aggregate](../packages/items/README.md#try-aggregate) computes up to eight named metrics, optionally grouped by a scalar field. The builder supports live previews and History counts. The [integration test](../tests/integration/aggregate.test.ts) covers grouping, downstream sorting, publication and leased execution.

## Remove Duplicates · 2026-12-21

[Remove Duplicates](../packages/items/README.md#try-remove-duplicates) supports whole items and composite fields, first or last selection, kept and removed previews and History counts. The [integration test](../tests/integration/remove-duplicates.test.ts) exercises validation, publication and leased execution.

## Limit · 2026-12-21

[Limit](../packages/items/README.md#try-limit) keeps first or last items with live previews, validation, worker execution and counts in History. The [integration test](../tests/integration/limit.test.ts) checks sorted input, empty output and a published run.

## Sort and collection ordering · 2026-12-21

[Sort](../packages/items/README.md#try-sort) supports stable multi-field ordering, item references, four data types, null placement, field priority controls and a before-and-after preview. The [integration test](../tests/integration/sort.test.ts) verifies publication, leased execution, downstream filtering and History.

## Filter and shared comparisons · 2026-12-21

[Filter](../packages/conditions/README.md) supports nested fields, item and source index references, AND/OR conditions, typed comparisons, preview samples and History counts. Condition and Switch share scalar comparison logic. The [integration test](../tests/integration/filter.test.ts) covers publication and leased execution.

## Split Out and collection processing · 2026-12-21

[Items](../packages/items/README.md) defines ordered, bounded collections. Split Out supports field and expression inputs, a live preview, published execution and inspection in History. Downstream nodes receive a single collection. Per-item execution remains open.

## Switch and dynamic outputs · 2026-12-21

[Switch](SWITCH.md) supports configurable outputs, typed comparisons, live previews, first or all matches and fallback. The [editor tests](../apps/web/tests/switch.test.mjs) cover connection identity, undo and layout. [Integration tests](../tests/integration/switch.test.ts) cover validation, preview, persistence, leased execution and history.

## Schedule Trigger · 2026-12-21

[Schedule Trigger](SCHEDULE_TRIGGER.md) supports presets, custom cron, time zones, previews, explicit activation, one-off runs and execution history. The [integration test](../tests/integration/schedules.test.ts) covers version pinning, concurrent polling, overdue runs, dispatch recovery, rerun and deactivation.

## Webhook Trigger · 2026-12-21

[Webhook Trigger](../packages/triggers/README.md) accepts authenticated GET and POST events. The builder can switch trigger type, capture a sample, use it for expression previews and activate or deactivate a pinned published version. PostgreSQL deduplicates deliveries before submission to BullMQ. [Integration tests](../tests/integration/webhooks.test.ts) cover production permissions, duplicate races, delivery failure, version switching, credential revocation, history and rerun.

## HTTP Request · 2026-12-21

The [HTTP Request node](../packages/nodes/readme.md#http-request) supports operator-approved destinations, bound API keys and bearer tokens, fixed and expression JSON bodies, and status or optional JSON output. [Integration coverage](../tests/integration/http-request.test.ts) exercises publication, a real loopback POST via the leased worker processor, removed approval and revocation. No schema change.

## Workspace credentials · 2026-12-20

The [credentials page](../apps/web/app/credentials/page.tsx) manages API keys and bearer tokens through [metadata-only responses](../apps/api/README.md#credentials). The [vault](../packages/credentials/README.md) provides encrypted storage, revision checks, irreversible revocation, key rotation and a worker resolver. [Integration tests](../tests/integration/credentials.test.ts) exercise the resolver with a synthetic leased node. HTTP Request is the first consumer.

## Drag-and-drop field mapping · 2026-12-20

[Map fields](../packages/expression-editor/src/FieldMapper.tsx) browses connected upstream outputs from Test or History. Filter fields, navigate nested objects and array indexes, and drag or activate a field to map it into the expression editor. [Usage and insertion behavior](../packages/expressions/README.md#map-fields-from-previous-outputs).

## Expression field autocomplete · 2026-12-20

The [expression editor](../apps/web/features/workflow-builder/expressions/ExpressionField.tsx) suggests field names and types from sample input or recorded data. Keyboard and pointer selection preserve adjacent template text. Nested objects, array indexes and representable quoted keys use the shared path evaluator. See [controls and examples](../packages/expressions/README.md#field-autocomplete).

## Live expression previews · 2026-12-20

The [inspector](../apps/web/features/workflow-builder/expressions/ExpressionPreview.tsx) shows typed values and errors as expressions or sample JSON change. Test captures routed outputs. History can pin one completed run for the workspace. Override current input independently of the recorded outputs and execution ID. See the [preview guide](../packages/expressions/README.md#live-preview).

## Expression editing · 2026-12-20

The [inspector](../apps/web/features/workflow-builder/expressions/ExpressionField.tsx) offers current input, execution ID and connected ancestors for Set field, Math and Condition in Expression mode. Insertion preserves surrounding text and positions the caret for a field path. The shared parser now accepts closing braces in quoted keys. [Integration coverage](../tests/integration/expressions.test.ts) verifies preview, reopen, worker processing, rerun with changed input, checkpoint retry and legacy fixed values.

## Sticky notes and groups · 2026-12-20

Use the toolbar to add a note in free space or right-click the canvas to place one. Drag the grip, resize from the corner, edit inline or cycle through five colors. Select two or more ungrouped nodes and choose Group. The frame follows its members through edits and auto-layout. Drag the frame grip to move members together. Ungroup preserves the nodes and edges. Annotations support undo, redo, fit, local drafts and server versions.

## Workflow auto-layout · 2026-12-20

The toolbar, canvas context menu and Shift+A organize the whole draft from left to right. The builder places disconnected groups separately and collects individual nodes in a grid. Repeating layout on an unchanged graph adds no undo step. [Tests](../apps/web/tests/auto-layout.test.mjs) cover the starter, uneven paths, merge inputs, invalid graphs, disconnected components, the node limit, shortcuts and undo.

## Alignment and distribution · 2026-12-20

The magnet toggles snapping to other nodes. Hold Alt to bypass it during a drag. Dashed guides mark alignment during canvas and palette drags. Arrange two or more selected nodes in a row or column from the selection toolbar or context menu. Distribute three or more horizontally or vertically to equalize gaps while retaining the other axis. Outer positions stay fixed when the span fits the selected nodes. Otherwise the layout expands from the first node to avoid overlap. [Regression tests](../apps/web/tests/alignment.test.mjs) cover geometry, zoom, undo and transient state.

## Palette drag and drop · 2026-12-20

Drag a palette item to empty canvas or onto a connection. The drag preview identifies the action and highlights the wire. Drop a Condition to choose which output continues the route. Escape cancels the drag. Click and keyboard activation still add a node. [Tests](../apps/web/tests/palette-drop.test.mjs) cover pointer gestures, release coordinates, overlapping connections, cancellation, port choices, capacity and undo.

## Context menus and edge insertion · 2026-12-20

Right-click empty canvas to add or paste nodes at the pointer, undo, redo, select all or fit the graph. Right-click nodes and selections for editing and clipboard actions. Right-click a connection to delete it or insert a node. The plus button on hovered or selected edges opens the same menu. [Tests](../apps/web/tests/edge-insertion.test.mjs) cover insertion, port selection, merge order, capacity checks, history, deletion and paste positioning.

## Multi-node editing · 2026-12-20

Ctrl/Cmd-click toggles individual nodes, Shift-drag draws a selection box and Ctrl/Cmd+A selects all nodes. Drag a selection to move it together. The selection toolbar provides copy, duplicate and delete. The clipboard keeps internal connections and branch ports, remaps internal expression references, and preserves relative positions. Each group edit is one undo step. [Tests](../apps/web/tests/multi-selection.test.mjs) cover selection, drag history, wiring, cut, paste and insertion limits.

## Live graph validation · 2026-12-20

The builder checks proposed connections, marks invalid nodes and edges, and lists issues with navigation to the inspector. Validation follows edits, undo and redo. Test, Publish and Run require a valid graph. Incomplete drafts can still be saved when structurally sound. [Regression tests](../apps/web/tests/validation.test.mjs) cover both starters, wiring rules, expressions, history, limits and rendered feedback.

## Editor shortcuts · 2026-12-20

The canvas toolbar exposes undo, redo and a keyboard menu. Use Ctrl or Cmd with Z, Shift+Z, C, X, V, D or S for undo, redo, copy, cut, paste, duplicate or save. Ctrl+Y also redoes. Delete and Backspace remove the selection. The editor keeps up to 80 changes and one clipboard per open workflow. Pasted nodes have fresh IDs. Undo restores deleted connections. Text fields retain native editing shortcuts.

## Canvas interactions · 2026-12-20

Solid node cards retain the 204 × 88 layout. Hover or keyboard focus reveals edit, duplicate, focus and delete controls. Duplication copies configuration into a disconnected node and respects the single-trigger constraint. Running nodes pulse and emitted routes carry a moving signal. Completed routes settle to their outcome color and unused routes stay dashed. Reduced motion keeps the static indicators. [Canvas tests](../apps/web/tests/canvas.test.mjs) exercise branch selection, toolbar labels and duplication.

## Builder state · 2026-12-20

Zustand now manages the editable graph and shared builder controls. [Store tests](../apps/web/tests/builder-store.test.mjs) cover workspace isolation, draft serialization, layout changes, execution badges, selection and edge cleanup.

## API integration · 2026-12-20

The web workspace uses [generic TanStack Query hooks](development/README.md#calling-workflow-apis-from-react) and a server-side Axios client. Workflow selection, run tracking, history, diagnostics and builder mutations share the provider. [Hook tests](../apps/web/tests/api-hooks.test.mjs) cover deduplication, invalidation and error handling.

## Live node status · 2026-12-20

The builder shows pending, running, succeeded, failed, skipped and cancelled states on nodes. Icons remain visible when zoomed out. [Tests](../apps/web/tests/node-status.test.mjs) cover status mapping and conditional routes. The builder polls active runs more frequently during the first five seconds while visible. Brief running states can fall between samples.

## Shared frontend foundation · 2026-12-18

[The UI workspace](../packages/ui/README.md) at `ff5e1d5` provides 51 shadcn modules. Commit `ddd9834` replaces the previous workflow screens with a Next.js starter. Commit `abcae39` adds a [gallery](../apps/web/features/design-system) for every UI module and StatusBadge. The [builder](../apps/web/features/workflow-builder) uses nested shadcn resizable panels, mobile sheets, a React Flow canvas, six node definitions, local draft storage and temporary execution results. Earlier editor milestones and test counts below are historical.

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

- **Web.** Root starter page with shared components, a theme switcher, notification preview and production authentication. The builder supports opening saved workflows, revision-checked saves, publishing immutable versions, testing drafts, queuing worker runs, retrying uncertain delivery and viewing the latest result for the loaded version. The history tab pages through worker runs across versions and shows the selected run’s node inputs, outputs, errors and attempt durations. Eligible failures offer a retry from the failed node. History selects the returned run and identifies the parent, restart node and reused outputs. The main toolbar can cancel its tracked worker run even while the canvas is being edited. History can cancel queued and running executions, then refreshes the authoritative status and attempts, including when the worker finishes first. History also starts a full rerun using the selected version’s effective input or a replacement JSON object. The new run links back to its source. The folder menu offers a reusable 17-node [order fulfillment starter](../apps/web/features/workflow-builder/model/order-starter.ts) using all six node types. A dedicated library remains pending.
- **Lifecycle.** Revision-checked saves, distinct draft and published versions, preview rollback, published worker runs and immediate in-process alternative. Ten built-ins cover multi-way routing, schedules, manual input, webhook events, object field updates, numeric transforms, branching, merging, HTTP requests and output. [Node registry](../packages/nodes/src/registry.ts).
- **Execution.** Deterministic input ordering, inactive branches, skip propagation, JSON isolation, per-node attempt records, run status transitions, bounded execution options, duplicate delivery handling, heartbeat and recovery. Graceful worker lifecycle. [Engine guide](../packages/engine/README.md).
- **Inspection.** API endpoints provide paginated run history, node inputs and outputs, attempt times/errors, retry provenance, reruns, cancellation and delivery retry. The builder Logs tab shares run selection with History and displays scoped API and worker events with a saved timeline fallback. Traces shares the same selection and shows expandable Tempo span timelines. Metrics compares run, queue and execution time and ranks nodes by combined attempt duration. Operators can use Grafana.
- **Operations.** Local and production access, read-only token support at the API, request validation, sanitized HTTP errors, DB health, local OpenAPI, rootless Podman and Docker Compose, backups, build and test automation. See [verification](PROJECT_CONTEXT.md#verification-matrix).

## Defects, limitations and open questions

### Code observations to reproduce before changing behavior

- [Run dispatch](../apps/api/src/modules/executions/executions.service.ts) returns `dispatched: true` for a run no longer queued without publishing another job. Treat it as an idempotent acknowledgement. A client must inspect status to know what happened.
- [Run history](../apps/api/src/modules/executions/queries/run-history.query.ts) shows inputs routed by edges. An expression can also read a non-immediate ancestor. That lookup is not recorded as a distinct input dependency. Inspect the source node's saved output if troubleshooting.
- [Scheduling](../packages/engine/src/planning/scheduler.ts) retains completed outputs for ancestor lookup and clones a referenced output on read. The API's graph and input limits are not a general memory budget. Measure larger workflows before lifting limits.

### Known operational limits

- Queue publication and committing the run are separate operations. A lost delivery can leave a queued row. Use Retry delivery on that run. Automatic expired-lease recovery does not address an unleased running row. Inspect [lease diagnostics](database/README.md#worker-leases) before manual intervention.
- Cancellation closes durable state and discards late outputs. It cannot forcibly stop a non-cooperative handler or reverse an external side effect. Preview rollback only affects database work in its transaction.
- Older workflows without the playground flag are excluded from the library. Historical prompt nodes have no current built-in executor. There is no public workflow archive/delete endpoint or general import/export UI.
- A workspace schema exists, but the application has no user sign-up, interactive account sessions, enforced member roles or per-tenant telemetry authorization. Production access still shares one workspace. Browser drafts can survive page reloads and sign-in changes.
- No AI provider or cyclic graph execution is registered. Published versions do not pin executor implementation versions.
- Telemetry is asynchronous, filtered, bounded and expiring. Empty logs or traces can reflect retention or collection timing. Distinguish missing data from store errors. Durable history comes from PostgreSQL.

## Verification evidence

The expression implementation pass reported 94 passing tests including Redis-enabled integration tests, 19 workspace typechecks, boundary checks and production builds. The rebuilt local stack was tested with preview and real worker dispatch. A browser test rejected a function call, inserted stable references, published a four-node graph and switched branches correctly on edited rerun. Earlier production-mode checks rejected anonymous API, web and Grafana access and returned native telemetry without dashboard URLs. These are historical results, not a guarantee about later checkouts.

See [handoff](HANDOFF.md) for verification of the current web app.
