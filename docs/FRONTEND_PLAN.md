# Production frontend plan

Proposed on 2026-12-18 against main at `b748162`. Phase 1 implemented on `frontend-workflow-library`. Later phases remain proposals. The goal is a dependable single-workspace workflow product where a user can build an automation, test it safely, publish a version, run it and diagnose a failed execution. Multi-user deployment needs further identity and isolation work.

## First release

Make **Workflows** the landing page. Give each saved workflow two destinations, **Editor** and **Executions**. Keep the main canvas available for editing and give a historical run its own stable URL. A direct link must open the selected run even if it is older than the first page of results.

A useful first session should take this path without documentation.

1. Choose **New workflow**. Name it and add a manual trigger to a blank canvas. Offer the existing order-routing example explicitly.
2. Add Math, connect it and map an input field with the expression picker. Test the current graph. Inspect the output and change a setting.
3. Save the draft, publish the saved revision and run that exact version. Show which version ran.
4. Open the execution, inspect a node and return to the editor without losing work. Rerun with changed input and compare both records.
5. On a failure, take the user to the failed attempt. Explain whether retrying delivery, retrying a failed node or rerunning from the start is available.

## Navigation and page ownership

| URL                                          | Intent                        | Change                                                                                                                         |
| -------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `/` → `/workflows`                           | Find or create work           | Keep redirect. Replace the basic list with name search, a clear creation action and per-row history.                           |
| `/workflows/new`                             | Create a workflow             | New static route. Keep local until first explicit Save. Replace the URL with the returned workflow ID after success.           |
| `/workflows/[workflowId]`                    | Edit latest graph             | Preserve existing links. Full-height builder with a version-aware action bar.                                                  |
| `/workflows/[workflowId]/executions`         | Browse run history            | Preserve URL. Render history independently of React Flow.                                                                      |
| `/workflows/[workflowId]/executions/[runId]` | Diagnose one run              | New route. Load by both IDs. Make Nodes, Logs and Traces addressable with a validated view query parameter.                    |
| `/playground`                                | Recover existing scratch work | Remove from primary navigation after creation works. Retain a compatibility entry until legacy drafts can be safely recovered. |

Start with a compact workspace header and workflow breadcrumbs. A workspace-wide Executions page, Credentials and Settings can justify a navigation rail once those destinations have real functionality. Avoid empty destinations and fabricated dashboard counts. Preserve the existing Nest `/playground/*` endpoints and shared contracts throughout the UI migration.

## Screen designs

### Workflows

Use a calm, light workspace with a dense list, generous row hit areas and a single primary action. Keep the workflow name and execution history as real links. Maintain search in the URL, preserve the server's recently updated ordering and offer an alphabetical sort locally. Distinguish an empty library, no search matches and a failed request. Show a recovery action if a scratch draft exists.

```text
Workflows                                             + New workflow
[ Search by name …                       ]   [ Recently updated ▾ ]
Workflow                                                  Actions
Order routing                                             Executions →
Invoice totals                                            Executions →
```

The names above are examples. The current list returns only ID and name. Add version, publication state, updated time and last run only after a summary contract exists. Avoid one request per workflow.

### Builder

```text
‹ Workflows  /  Invoice totals    Editor | Executions    Draft v2
Saved to server                              Test   Save   Publish
┌──────────────────────────────────────────┬─────────────────────┐
│ + Add node                               │ Math                │
│                                          │ Input · Settings    │
│   [Manual trigger] ──▶ [Math] ──▶ [End]  │ Field     total     │
│                                          │ Operation Multiply  │
│                                          │ Value   Expression  │
│  −  +  Fit                               │ {{ $json.factor }}  │
├──────────────────────────────────────────┴─────────────────────┤
│ Test result   •   Selected node   •   Input / Output / Error   │
└────────────────────────────────────────────────────────────────┘
```

- Center the graph on a muted dotted canvas. Use icons and labels for node kinds, explicit named ports, a visible selected edge and distinct text/icon indicators for failures, skips and active attempts. Keep the existing connection picker as a keyboard alternative to dragging.
- Open a searchable add-node panel on demand. Group the six available kinds by category. Selecting a node opens a collapsible inspector. Keep field mapping close to input data. Preserve Fixed mode, stable ID references and inline syntax validation. Only display sample values from a clearly identified test, and invalidate stale results on edits.
- Make the primary action reflect the lifecycle below. Provide a reason for unavailable actions. Keep full execution history outside the canvas. Use the bottom drawer for temporary results or a concise link to the current worker run.
- On narrow screens use one panel at a time, expose connection and edit controls without dragging, and prioritize opening runs and inspecting data. Preserve canvas position when panels close.

### Execution detail

On desktop show a run list, a node/attempt list and the selected input/output inspector. On small screens drill down with a visible back path. Keep workflow name, version, start time, duration, status and lineage visible. Show full JSON on demand, with large outputs collapsed and clear copy controls. Distinguish skipped, failed, cancelled and reused nodes. Preserve native run-scoped Logs and Traces, including separate loading, unavailable and empty states. Production never emits Grafana links.

The latest editable graph may differ from the executed version. Use the recorded node history. A historical canvas needs the correct version's edges and coordinates from the backend. Never overlay an old execution on a different draft.

## Interaction contract

| Situation                            | Primary action         | Guardrail                                                                                                                     |
| ------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| New or edited                        | Save draft             | Local recovery and server persistence have distinct indicators. Allow temporary tests of unsaved changes.                     |
| Saved draft                          | Publish                | Validate the saved revision. On validation failure keep the draft and focus the relevant field when identifiable.             |
| Published and clean                  | Run vN                 | Submit that version ID once. Edits disable Run until saved and republished. Publishing alone does not activate a trigger.     |
| Local changes conflict with server   | Review changes         | On 409 retain the local copy. Offer to save as a separate workflow or explicitly reload the server copy. No silent overwrite. |
| Dispatch uncertain                   | Check run              | Retain the returned run ID. Retry delivery on the same queued record. Never automatically submit a second run.                |
| Queued or running                    | View execution         | Poll while active, prevent duplicate requests and confirm cancellation. Explain that completed work may persist.              |
| Eligible failure                     | Retry from failed node | Show the reused outputs and link to the child run. Rerun starts over on the original version.                                 |
| Authentication or permission failure | Explain access         | Preserve work on 401/403. Hide editing actions only when capability is known. Enforce authorization on the server.            |

New drafts need an independent browser key. Preserve `workflow-playground-v1` and existing per-workflow keys until migration. Offer resume or start fresh without deleting data silently. When saving for the first time, associate the server revision with the new ID before clearing local recovery state. Prevent stale requests from overwriting later edits. Keep secrets out of browser drafts. An explicit discard action must explain its effect.

## Technical plan

- Keep Next.js App Router, React Flow, TypeScript, CSS Modules and Lucide. Use shared layouts for navigation and route-level loading/error boundaries. Default to Server Components for read-only pages. Keep interactive canvas, inspectors and polling behind client boundaries.
- Preserve the [workflow actions](../apps/web/features/workflow-editor/actions.ts), [execution actions](../apps/web/features/executions/actions.ts) and [server API client](../apps/web/lib/api/client.ts). Move listing to the library or a shared feature API when separating the routes. Keep caller credentials and private telemetry URLs server-side.
- Split the [editor hook](../apps/web/features/workflow-editor/hooks/useWorkflow.ts) incrementally by graph editing, draft persistence and execution. Preserve [session reducer](../apps/web/features/workflow-editor/store/editor.store.ts) invariants. React Flow owns graph state, the URL owns selected workflow/run, PostgreSQL owns persisted versions and run status. Avoid duplicate stores.
- Extract reusable navigation, buttons, fields, dialog/focus handling, tabs and status treatments into [shared UI](../packages/ui) as needed. Define semantic color, spacing, type and focus tokens. Keep workflow-specific panels in [web features](../apps/web/features). Use compact readable typography, monospace for JSON and expressions, and consistent state labels across screens.
- Keep current polling first. Reuse [history logic](../apps/web/features/executions/hooks/useExecutionHistory.ts) while decoupling its selection from the dialog. Cancel or ignore stale responses. Avoid loading the editor bundle on execution-only routes.

## Backend dependencies

| Desired capability               | Current gap and proposed contract                                                                                                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enriched library                 | Add a workspace-scoped paginated summary query with ID, name, latest version/publication metadata, updated time and nullable latest run with its version. Preserve the old list response for existing consumers. |
| Workspace execution feed         | No cross-workflow listing today. Add scoped cursor pagination, filters and workflow identity before shipping global history or dashboard metrics.                                                                |
| Historical graph                 | Run detail has node history. Supply a read-only graph for the run's version before rendering historical topology.                                                                                                |
| Permission-aware navigation      | Current production access uses token forwarding. Add a server-derived capability response before promising role-specific UX. Account login, membership and tenant isolation need independent backend work.       |
| Archive, credentials, scheduling | Require lifecycle endpoints, credential policy and trigger semantics respectively. Leave them outside the initial release.                                                                                       |

## Delivery sequence and acceptance gates

| Phase                   | Reviewable outcome                                                                                                  | Acceptance gate                                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Library and creation | Shared shell, Workflows list, search, empty/error states, blank creation route and first save using existing editor | Create, reload and reopen without losing data. Opening a second workflow shows its own graph. Legacy scratch work survives. No API changes needed.                                                                     |
| 2. Builder              | Canvas-first layout, palette, inspector, expression mapping, save/conflict behavior and test results                | Build the order-routing graph by pointer and keyboard. Verify a malformed expression, a stale revision, preview rollback and publish/run of the correct version.                                                       |
| 3. Executions           | Dedicated history and run URLs, native diagnostics and lifecycle controls                                           | Deep-link to an older run, refresh and navigate back. Test uncertain dispatch, cancellation, retry, edited rerun and unavailable telemetry.                                                                            |
| 4. Release checks       | Responsive and accessibility fixes, browser coverage, dependency and deployment review                              | Check keyboard focus, contrast, screen-reader status, reduced motion and narrow layouts. Verify open local and authenticated production behavior with read-only and write credentials. No Grafana links in production. |
| 5. Optional expansion   | Server-backed summaries, global monitoring and integration surfaces                                                 | Add only once contracts, permissions and tests exist. Coordinate with the [platform roadmap](ROADMAP.md).                                                                                                              |

For each phase run the [verification matrix](PROJECT_CONTEXT.md#verification-matrix) and record browser results with synthetic data. Add repeatable browser journeys for creation through worker completion and failure recovery. Existing web tests cover utilities and state, so a browser test runner and CI environment still need to be chosen. Keep each phase independently reviewable and preserve existing URLs during rollout.

## Next implementation task

Build the phase 2 action bar in [WorkflowHeader](../apps/web/features/workflow-editor/components/WorkflowHeader.tsx). Reuse Material 3 roles and shadcn components. Make local edits, server revisions and published versions distinguishable and preserve keyboard access to testing, saving, publishing and running. Keep the library and scratch recovery routes intact.
