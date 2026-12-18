# Session handoff

**Snapshot taken 2026-12-18.** The new starter is in the working tree on `rebuild-frontend` after `ff5e1d5`, the last verified commit containing the original web screens.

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

The [Next.js web workspace](../apps/web) now has a single [home page](../apps/web/app/page.tsx) and [shared component preview](../apps/web/components/ComponentPreview.tsx). React Flow, editor state, the playground, library and execution pages were removed. Production still uses the existing proxy for caller authentication. Workflow API routes, browser storage, database records and workers were left untouched.

Four branches were renamed locally and on GitHub without changing their tips. Their current names are `restructure-codebase`, `workflow-execution-engine`, `workflow-expressions` and `workflow-run-transition-history`. Use descriptive kebab-case names for new branches and follow the branch rule in [AGENTS.md](../AGENTS.md).

Three unrelated changes predate the UI work.

- `Phases.md` is an untracked planning note.

- `apps/api/reminder.md` was deleted locally but still tracked at the baseline. Its earlier reliability checklist is available via Git history. Leave the deletion alone.
- `future.md` was an untracked user note. It raises a possible V8-based expression backend and a separate browser-preview question. It may be absent on a fresh clone. The substance is preserved in [the roadmap](ROADMAP.md#1-finish-the-expression-editing-experience). Leave the file alone.

Never stage these incidentally. No application secrets or environment values are required to read this handoff. Do not copy a populated environment between machines. A new checkout needs its own local configuration.

## Verification

The frozen Bun install, workspace boundary check, Compose validation, 19 type checks (18 cached) and Next.js production build passed. The local production preview in local access mode returned HTTP 200 for the home page and icon and 404 for both former workflow pages. Lint and all six web and UI tests passed. The isolated Podman starter image returned 200 locally and 401 without credentials in production mode. Browser access was unavailable. Manually verify the theme toggle, dialog, form and toast before shipping. The existing Compose stack has not been replaced. Use `bun run podman:up` when a full local rebuild is requested.

## First next action

Decide the first product screen with the user. Reuse the [UI kit](../packages/ui/README.md) and consult the [API contracts](ARCHITECTURE.md#http-contracts). Restore feature-specific dependencies only as needed. The server still uses the `/playground` API prefix. The former browser code is available in Git at `ff5e1d5`.

## Refresh this file at the next stopping point

Replace this snapshot with the new date, last verified revision and branch, completed user objective, deliberate exclusions, current local changes, exact checks and failures, runtime state, blockers and next executable step. Link new decisions and move finished roadmap items into progress. Record only synthetic examples, never tokens, raw logs or private data.
