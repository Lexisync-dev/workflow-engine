# Session handoff

**Snapshot taken 2026-12-26.** Local branch `frontend-data-inspector` starts at `1feff6e` on main. Verified code through `a506d35`. No push or running stack replacement. Preserve unrelated future.md, packages/database/src/options.ts, .agents/, .codex/ and .minimalistic/ changes.

## Resume in five minutes

1. Read [AGENTS.md](../AGENTS.md) and [project context](PROJECT_CONTEXT.md). Run the read-only checks below. Compare HEAD with this snapshot. If the branch or files have changed, use current user intent and source first.
2. Read [progress and defects](PROGRESS.md), [decisions](DECISIONS.md), [system contracts](ARCHITECTURE.md) and [roadmap](ROADMAP.md). Existing in-depth guides live under [architecture](architecture/README.md), [development](development/README.md), [database](database/README.md) and [execution engine](execution-engine/README.md).
3. For an expression task, open [the package guide](../packages/expressions/README.md), [parser](../packages/expressions/src/parser.ts), [evaluator](../packages/expressions/src/index.ts), and [end-to-end fixture](../tests/integration/expressions.test.ts). Check local setup before executing database or network tests.

```sh
git status -sb
git log -5 --oneline --decorate
git diff --stat
git diff --cached --stat
git log --oneline e0f3215..HEAD
```

## Exact stopping point

[Workspace phases 27–36](PROGRESS.md) have separate local commits. API startup applies migration 1797610000000. Upgrade the API, worker, scheduler and web together. Drain unfinished debug runs before downgrading. See [debug and dependency contracts](../apps/api/README.md#conditional-debugging-and-dependency-inspection).

To try this in a matching development stack, open Project cost from Templates and double-click Copy hours. In Output, create a named fixture with an object keyed by the out port. Pin it, inspect it and clear the pins. Publish and run with a breakpoint on Copy hours, then step, add watches and continue. Search the workflow output for cost. Open Dependencies and Notifications for the workspace views.

## Earlier milestones

[Group By, Flatten, Date & Time and Text](TRANSFORMATIONS.md) are implemented with a shared [inspector](../apps/web/app/builder/TransformSettings.tsx), [transformations](../packages/node-definitions/src/transformations/transform.ts) and [executor factory](../packages/nodes/src/transformations/transform.ts). The worker and browser use the same transformations. No migration or new service.

[Join](JOIN.md) adds reusable [named inputs](../packages/node-definitions/readme.md#input-ports), a [hash join](../packages/items/src/join.ts), [inspector](../apps/web/app/builder/JoinSettings.tsx), [executor](../packages/nodes/src/flow-control/join/execute.ts) and History counts. Existing edges default to `in`. No new migration. Each side supports one scalar match key.

[Append Collections](../packages/items/README.md#try-append-collections) combines active branches in source ID order and reindexes their rows. The [inspector](../apps/web/app/builder/AppendPreview.tsx) supports ascending and descending order, local previews and recorded output. History reports active collections and output items. No additional migration.

[Loop Over Items](LOOP_OVER_ITEMS.md) processes ordered inline steps and emits one collection. The [journal](../packages/orchestrator/src/loop-journal.ts) stores completed batches under the run lease. The [migration](../packages/database/src/migrations/1797540000000-loop-batches.ts) was verified on the local Podman database after updating main. Arbitrary subgraphs and per-item HTTP calls remain out of scope.

[Aggregate](../packages/items/README.md#try-aggregate) adds grouped and overall [summary calculations](../packages/items/src/aggregate.ts), a [metric editor](../apps/web/app/builder/AggregateSettings.tsx) and input and output counts in History. No migration or new service.

[Remove Duplicates](../packages/items/README.md#try-remove-duplicates) compares [item values](../packages/items/src/remove-duplicates.ts) or selected fields. See the [inspector](../apps/web/app/builder/DuplicatePreview.tsx) and [leased execution test](../tests/integration/remove-duplicates.test.ts). No migration or new service.

[Limit](../packages/items/README.md#try-limit) adds first and last slicing, a [live preview](../apps/web/app/builder/LimitPreview.tsx), a [worker handler](../packages/nodes/src/transformations/limit/execute.ts) and kept and excluded counts in History. No migrations or new services.

[Sort](../packages/items/README.md#try-sort) uses the restructured [items package](../packages/items/src), [rules](../packages/node-definitions/src/transformations/sort.ts), [inspector](../apps/web/app/builder/SortRules.tsx) and [executor](../packages/nodes/src/transformations/sort/execute.ts). Filter and Sort use the same item field grammar and sample preview chain. No migration or new service.

[Filter](../packages/conditions/README.md) uses a [shared predicate](../packages/node-definitions/src/transformations/filter.ts), [item collections](../packages/items/src/index.ts), [inspector](../apps/web/app/builder/FilterRules.tsx) and [executor](../packages/nodes/src/transformations/filter/execute.ts). Successful run detail adds optional itemCounts. No migration.

[Split Out](../packages/items/README.md) shares the collection constructor between the [preview](../apps/web/app/builder/SplitOutPreview.tsx) and [executor](../packages/nodes/src/transformations/split-out/execute.ts). The [integration test](../tests/integration/split-out.test.ts) checks preview, publication, leased execution and history. No migration or new service.

[Switch](SWITCH.md) adds editable output ports through the [shared registry](../packages/node-definitions/src/core/registry.ts). Review the [rules UI](../apps/web/app/builder/SwitchRules.tsx), [executor](../packages/nodes/src/flow-control/switch/execute.ts) and [integration test](../tests/integration/switch.test.ts). There is no new migration or service.

The [Schedule Trigger guide](SCHEDULE_TRIGGER.md) covers presets, custom cron, time zones, previews and activation. The [standalone scheduler](../apps/api/src/scheduler.ts) uses the API image and the [schedule service](../packages/triggers/src/schedules.ts). The [migration](../packages/database/src/migrations/1797530000000-schedules.ts) adds schedules and occurrence records. The [inspector](../apps/web/app/builder/SchedulePanel.tsx) separates draft previews from the live version. Each overdue schedule admits one occurrence and advances to the next future match. Previously admitted runs can overlap.

The [webhook guide](WEBHOOK_TRIGGER.md) covers setup, sample capture, live delivery and troubleshooting. The [package reference](../packages/triggers/README.md) describes the API, transaction boundaries and deployment. The [service](../packages/triggers/src/webhooks.ts), [API](../apps/api/src/modules/webhooks/webhooks.controller.ts), [migration](../packages/database/src/migrations/1797520000000-webhooks.ts), dedicated credential kind, [inspector](../apps/web/app/builder/WebhookPanel.tsx) and worker handler are implemented. A saved draft supports one-shot test capture. Only explicit activation connects a published version to the live endpoint.

[HTTP Request](../packages/nodes/readme.md#http-request) is registered. [Builder settings](../apps/web/app/builder/HttpSettings.tsx) use the server's approved targets and metadata-only credential list. The [executor](../packages/nodes/src/integrations/http-request/execute.ts) receives access through the [leased handler](../packages/orchestrator/src/http-request.ts). No migration was required. An empty target list disables outbound requests.

[Credential storage and rotation](../packages/credentials/README.md), [migration](../packages/database/src/migrations/1797510000000-credentials.ts), [management API](../apps/api/README.md#credentials) and [web UI](../apps/web/app/credentials) are implemented. HTTP Request consumes credentials only during leased execution. The setup is optional for existing workflows.

[Field mapping](../apps/web/app/builder/field-mapping.ts) and the [mapper UI](../apps/web/app/builder/FieldMapper.tsx) use recorded outputs and the same shared path rules as autocomplete. Mapping changes the expression in one undoable edit. No API or database changes.

[ExpressionField](../apps/web/app/builder/ExpressionField.tsx) supports field autocomplete with keyboard navigation. [Shared completions](../packages/expressions/src/index.ts) use the same data source and upstream restrictions as live previews. The list shows up to 40 matching keys and types. See [usage](../packages/expressions/README.md#field-autocomplete). No API or database changes.

[Live preview](../apps/web/app/builder/ExpressionPreview.tsx) uses [in-memory samples and snapshots](../apps/web/app/builder/expression-preview.ts). Test captures the last graph's emitted ports. History → Use for previews selects a terminal run. The sample override replaces only `$json`. The shared result mapper returns an optional `executionId` so tests can resolve the real temporary ID. Older responses lack that field. No schema migration.

[Expression editor](../apps/web/app/builder/ExpressionField.tsx) uses the shared suggestion helper and the graph package for ancestor lookup. [Parser](../packages/expressions/src/parser.ts) recognizes quoted delimiters without changing fixed mode. The web workspace now depends directly on `@workflow/expressions`. No database change.

[Canvas annotations](../apps/web/app/builder/AnnotationsLayer.tsx) support inline editing, colors, resizing notes, grouping and moving selected nodes, undo and fit. [Draft persistence](../apps/api/src/modules/workflows/services/workflow-draft.service.ts) uses versioned JSONB with a new migration. See [API limits](../apps/api/README.md#workflow-operations). Annotations stay outside execution graphs.

[Auto-layout](../apps/web/app/builder/auto-layout.ts) uses `@workflow/graph` directly in the web workspace. Run it from the toolbar, the canvas menu or Shift+A. It changes positions across the workflow as a single undoable layout edit. It fits the view and leaves execution order, port wiring and graph data intact. The arrangement reduces crossings but cannot guarantee that all curves avoid all tiles.

[Alignment](../apps/web/app/builder/alignment.ts) uses React Flow measurements or the 204 × 88 tile size. The builder converts a six-screen-pixel tolerance to flow coordinates. Dragged nodes share one translation. The palette uses the same calculation. Guides and the magnet preference are transient per workspace. The [Arrange menu](../apps/web/app/builder/AlignmentControls.tsx) applies each layout as one undoable change without invalidating execution badges.

[Palette gestures](../apps/web/app/builder/usePaletteDrag.tsx) use pointer capture. The compact drawer stays mounted and hides during a drag. The [drop rules](../apps/web/app/builder/palette-drop.ts) route an empty canvas drop to the existing add action using React Flow coordinates. A connection drop reuses the store's edge insertion action. Conditions open a branch chooser before editing. Triggers and outputs cannot split a connection.

[Canvas menus](../apps/web/app/builder/CanvasMenu.tsx) handle the canvas, nodes, selections and connections. The edge plus button opens the same insertion choices as right-click. [Edge insertion](../apps/web/app/builder/edge-insertion.ts) validates the replacement graph before the Zustand store records one undo step. It preserves the original source port and target input order, makes room in tight layouts and selects the new node. Condition insertion requires a choice of outgoing branch. The other branch is available for manual wiring.

[Multi-selection](../apps/web/tests/multi-selection.test.mjs) uses React Flow node selection flags in Zustand. Only a single selection has an inspector target. Group moves keep existing connections. Clipboard operations retain relative positions and internal edges, remap internal expression references and select the copies. Reconnect external inputs after pasting. A paste that would introduce a second trigger or exceed graph limits is rejected in full.

The [builder](../apps/web/app/builder/Builder.tsx) and API now use [shared graph checks](../packages/contracts/src/workflows/validation.ts). The canvas shows validation status and lets users focus a node from the issue list. The store rejects invalid connections before history changes. Save accepts structurally sound incomplete drafts. Existing published versions and database schemas are unchanged.

[Editor controls](../apps/web/app/builder/EditorControls.tsx) use the workspace Zustand store for undo, redo, single-node and group copy, cut, paste, duplication and deletion. Ctrl or Cmd + S invokes the existing Save action. History and clipboard reset on reload. [History tests](../apps/web/tests/editor-history.test.mjs) cover grouped typing and dragging, saved revisions and clipboard limits.

The [canvas](../apps/web/app/builder/Canvas.tsx) uses solid node surfaces, screen-sized actions and animated execution paths. [Route mapping](../apps/web/app/builder/node-status.ts) checks the emitted output port before highlighting an incoming merge edge. Only the editor changes. Existing drafts and workflow versions use the same graph format.

The [builder store](../apps/web/app/builder/builder-store.ts) holds the editable graph and shared UI state for one workspace. [Query hooks](development/README.md#calling-workflow-apis-from-react) own requests. Run `bun install --frozen-lockfile` on a fresh checkout. The saved draft format and server contracts are unchanged.

The [canvas](../apps/web/app/builder/Canvas.tsx) shows live worker attempts, completed previews and matching history dispatches. [Status mapping](../apps/web/app/builder/node-status.ts) infers skipped paths from missing output ports and marks unattempted nodes skipped at termination. Graph edits clear badges while moving nodes preserves them. No schema or API changes.

The [Next.js web workspace](../apps/web) has a [home page](../apps/web/app/page.tsx) and a searchable [design system gallery](../apps/web/app/design-system) with 52 examples at `/design-system`. The [builder](../apps/web/app/builder) at `/builder` opens an order-routing example or the last manually saved browser draft. Resize or collapse the palette, inspector and results. At 920px and below the side panels become sheets. Test workflow uses a temporary API preview with the caller’s credentials. Save persists to PostgreSQL. Publish freezes the saved revision and Run dispatches its version to the queue. The folder menu opens saved workflows, a new graph or a fresh order fulfillment example via `/builder?workflow=order-starter`. Reloading `/builder?workflow=<id>` loads the current version and its latest worker result. Open the **History** tab next to **Execution results** to view older runs across all published versions. Select a run and expand a node to inspect incoming values and attempts. Active selections refresh every two seconds while History is visible. Switching tabs keeps the selected run and expanded node. Starting a test or run switches to Execution results. History offers **Retry from failed node** for failed runs with an API-provided failedNode. It selects the returned run, keeps the original version and input, and identifies reused upstream outputs. Retry delivery resubmits the queued retry ID. The toolbar replaces Run with Cancel run when a worker run is dispatched or a reopened run is confirmed active. This sends cancellation immediately. History also offers inline confirmation for a selected active run. The builder fetches the selected run again after cancellation or a conflict. **Rerun** opens an inline form. Same input omits the override, while Edit input validates a replacement JSON object, including an explicit empty object. History selects and tracks the returned run. A delivery retry uses its existing ID.

Four branches were renamed locally and on GitHub without changing their tips. Their current names are `restructure-codebase`, `workflow-execution-engine`, `workflow-expressions` and `workflow-run-transition-history`. Use descriptive kebab-case names for new branches and follow the branch rule in [AGENTS.md](../AGENTS.md).

**Traces** and **Logs** share the selected run with History. Traces shows run-scoped Tempo spans with expandable timing and attempt details. Both views use the same polling and refresh controls. Both poll visible active runs and briefly check for late entries after completion. **Logs** shows filtered API and worker events. Empty or unavailable logs fall back to a labeled timeline. See [architecture](ARCHITECTURE.md) for access and retention.

**Metrics** shares run selection with History, Logs and Traces. It derives per-run and per-attempt times from the saved execution records. Active runs refresh every 2.5 seconds while visible. Expand node rows for individual attempt outcomes and durations.

The builder uses the marble and charcoal themes. [Node symbols](../apps/web/app/builder/NodeGlyph.tsx) use the catalog colors across the editor and history. Below 60% zoom the canvas simplifies captions. Open the zoom percentage menu for presets, actual size, selection focus or workflow fit. Stored coordinates and port IDs are unchanged.

## Verification

The production Next.js Webpack build passed. On 2026-12-26 all 24 workspace typechecks passed (16 cached), as did boundary checks and 212 web tests. The branch also passed 57 isolated integration tests and 36 non-integration Turbo tasks including dependencies (20 cached). The six Chromium scenarios passed against disposable services with the real worker and scheduler. They cover autosave conflicts, webhook credential replacement, rendering, worker stepping and inspection, dependency and notification navigation, mobile settings and named fixtures.

A single local Chrome run measured synthetic React Flow mounts of 163, 280 and 494 ms and pans of 30, 31 and 33 ms for 100, 500 and 1,000 nodes respectively. These are observations with simple nodes, not timing budgets for production graphs. Actual workflows retain the 40-node and 80-edge limits. Hosted CI and assistive technology checks remain unverified.

To repeat from the repository root with a working Podman socket, local Chrome, Bun, Node and ports 26301/26302 free, use a development environment without production credentials. The harness starts its own disposable database and Redis, API, worker, scheduler and Next server.

```sh
(cd apps/web && node node_modules/next/dist/bin/next build --webpack)
(cd apps/web && CHROME_BIN=/usr/bin/google-chrome bun run test:e2e)
```

### Earlier verification

At `0cc6712`, 203 web tests passed and 24 typecheck tasks succeeded (22 cached). The non-integration Turbo run passed 36 tasks (20 cached) before the final comparison refinement. All 57 integration tests passed with disposable PostgreSQL and Redis, including direct leased execution and migration round trips. Boundaries and tracked-file Biome passed. Root lint also includes unrelated local skill and demo files with formatting errors. Host Turbopack could not bind a port. A clean Podman production build passed and a temporary web container in local access mode returned HTTP 200 on /, /builder, /templates, /executions, /credentials and /versions. Interactive browser testing and live scheduler-to-worker delivery remain unverified.

At `9cb5206`, 194 web tests and 10 API tests passed. All 24 typecheck tasks passed (16 cached) despite sandbox warnings from the shell version manager. Boundary checks and the web production build passed. HTTP checks returned 200 on /, /executions, /credentials, /versions and /builder. The temporary preview was stopped. A targeted integration test passed 28 assertions with disposable PostgreSQL and Redis, including rename conflicts, invalid requests, scoped listing and run filters. Browser control was unavailable. No interactive walkthrough or live worker test for these changes.

On `f12d7cf` plus Metrics, all 170 web tests and typecheck passed. Isolated Chrome checks used synthetic data at 390, 788 and 1240 pixels in light and dark themes. The temporary fixture was removed. No live worker or telemetry service was tested for this redesign.

On `72622f5` plus the inspector, web typecheck and 167 web tests passed. Isolated Chrome checks covered the 788px drawer and 1440px desktop layout, both themes, inline rename, selection changes, validation and retry settings.

On `27f1523` plus the palette, web typecheck and 164 web tests passed. Isolated Chrome checks used a temporary Next.js development server for toolbar widths from 320 to 1440 px, both themes, drawer search, category collapse, favorites and recent additions after reload. No worker or database checks were required for this UI change.

On `bc7b30a` plus Respond to Webhook, 39/39 Turbo tasks passed uncached at concurrency 3 with disposable PostgreSQL and Redis, including 161 web and 57 integration tests. The production build passed 25 tasks with 22 cached. Boundary checks passed. A separate live API and BullMQ worker returned the same custom 201, JSON and header twice for one authenticated event with one successful workflow run. The temporary services were removed. No manual browser walkthrough was performed. Repository lint flags unrelated import ordering in `.env.webhook-demo/send.mjs`.

## First next action

After publication, verify the Docker-backed browser step and Linux screenshot baseline on the hosted runner. Then check real 40-node graphs and long histories with mobile and keyboard navigation. See [workspace follow-up](ROADMAP.md#workspace-follow-up).

## Refresh this file at the next stopping point

Replace this snapshot with the new date, last verified revision and branch, completed user objective, deliberate exclusions, current local changes, exact checks and failures, runtime state, blockers and next executable step. Link new decisions and move finished roadmap items into progress. Record only synthetic examples, never tokens, raw logs or private data.
