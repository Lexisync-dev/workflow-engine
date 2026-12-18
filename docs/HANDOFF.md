# Session handoff

**Snapshot taken 2026-12-19.** Toolbar cancellation is in the working tree on `workflow-history-reruns` after `f41c95a`. The old workflow screens are available at `ff5e1d5`.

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

The [Next.js web workspace](../apps/web) has a [home page](../apps/web/app/page.tsx) and a searchable [design system gallery](../apps/web/app/design-system) with 52 examples at `/design-system`. The [builder](../apps/web/app/builder) at `/builder` opens an order-routing example or the last manually saved browser draft. Resize or collapse the palette, inspector and results. At 920px and below the side panels become sheets. Test workflow uses a temporary API preview with the caller’s credentials. Save persists to PostgreSQL. Publish freezes the saved revision and Run dispatches its version to the queue. The folder menu opens saved workflows, a new graph or a fresh order fulfillment example via `/builder?workflow=order-starter`. Reloading `/builder?workflow=<id>` loads the current version and its latest worker result. Open the **History** tab next to **Execution results** to view older runs across all published versions. Select a run and expand a node to inspect incoming values and attempts. Active selections refresh every two seconds while History is visible. Switching tabs keeps the selected run and expanded node. Starting a test or run switches to Execution results. History offers **Retry from failed node** for failed runs with an API-provided failedNode. It selects the returned run, keeps the original version and input, and identifies reused upstream outputs. Retry delivery resubmits the queued retry ID. The toolbar replaces Run with Cancel run when a worker run is dispatched or a reopened run is confirmed active. This sends cancellation immediately. History also offers inline confirmation for a selected active run. The builder fetches the selected run again after cancellation or a conflict. **Rerun** opens an inline form. Same input omits the override, while Edit input validates a replacement JSON object, including an explicit empty object. History selects and tracks the returned run. A delivery retry uses its existing ID.

Four branches were renamed locally and on GitHub without changing their tips. Their current names are `restructure-codebase`, `workflow-execution-engine`, `workflow-expressions` and `workflow-run-transition-history`. Use descriptive kebab-case names for new branches and follow the branch rule in [AGENTS.md](../AGENTS.md).

Three unrelated changes predate the UI work.

- `Phases.md` is an untracked planning note.

- `apps/api/reminder.md` was deleted locally but still tracked at the baseline. Its earlier reliability checklist is available via Git history. Leave the deletion alone.
- `future.md` was an untracked user note. It raises a possible V8-based expression backend and a separate browser-preview question. It may be absent on a fresh clone. The substance is preserved in [the roadmap](ROADMAP.md#1-finish-the-expression-editing-experience). Leave the file alone.

Never stage these incidentally. No application secrets or environment values are required to read this handoff. Do not copy a populated environment between machines. A new checkout needs its own local configuration.

## Verification

Production build, web type checking, lint, workspace boundaries and 28 web tests passed. A new synthetic starter run transitioned from running to cancelled through the toolbar’s server action on the local worker. The status helper no longer offered cancellation after the final poll. Browser interaction remains unverified. The toolbar keeps a single button at a stable width during state changes. A separate preview uses port 3031. Podman web still requires rebuilding for the toolbar change.

## First next action

Check the toolbar in a browser during a worker run, including after a canvas edit. Fast runs may finish before a click. Verify mobile sheets and the gallery on both themes. Reuse the [UI kit](../packages/ui/README.md) and consult the [API contracts](ARCHITECTURE.md#http-contracts). Restore feature-specific dependencies only as needed. The server still uses the `/playground` API prefix. The former browser code is available in Git at `ff5e1d5`.

## Refresh this file at the next stopping point

Replace this snapshot with the new date, last verified revision and branch, completed user objective, deliberate exclusions, current local changes, exact checks and failures, runtime state, blockers and next executable step. Link new decisions and move finished roadmap items into progress. Record only synthetic examples, never tokens, raw logs or private data.
