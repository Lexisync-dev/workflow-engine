# Session handoff

**Snapshot taken 2026-12-18.** The last pushed revision on `frontend-workflow-library` is `1d01c40`. The working tree removes the frontend at the user’s request. No replacement has been scaffolded.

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

The old library, playground, execution viewer, shared React UI package and web container target are removed. The old implementation and design plan remain accessible at `1d01c40`. The Nest [API](../apps/api/README.md), worker, shared workflow packages and observability stack remain. Keep the `/playground` API contracts intact.

Four branches were renamed locally and on GitHub without changing their tips. Their current names are `restructure-codebase`, `workflow-execution-engine`, `workflow-expressions` and `workflow-run-transition-history`. Use descriptive kebab-case names for new branches and follow the branch rule in [AGENTS.md](../AGENTS.md).

Three unrelated local changes were present during frontend planning.

- `Phases.md` is an untracked platform checklist. It predates the current status of expressions and is separate from frontend delivery phases. Preserve it.

- `apps/api/reminder.md` was deleted locally but still tracked at the baseline. Its earlier reliability checklist is available via Git history. Leave the deletion alone.
- `future.md` was an untracked user note. It raises a possible V8-based expression backend and a separate browser-preview question. It may be absent on a fresh clone. The substance is preserved in [the roadmap](ROADMAP.md#1-finish-the-expression-editing-experience). Leave the file alone.

Never stage these incidentally. No application secrets or environment values are required to read this handoff. Do not copy a populated environment between machines. A new checkout needs its own local configuration.

## Frontend reset verification

The old web container was removed without changing volumes or restarting the other nine services. Compose validation passed and local API health returned 200. Frozen dependency installation, boundary checks, all 17 uncached workspace type checks and the API and worker builds passed. No browser or worker execution was required for the removal.

## First next action

When requested, design the new frontend from scratch. Review [HTTP contracts](ARCHITECTURE.md#http-contracts) and [node metadata](../packages/node-definitions/readme.md). Register the new client in the boundary checker, build pipeline and Compose when adding it. Keep server-only packages outside the browser bundle.

## Refresh this file at the next stopping point

Replace this snapshot with the new date, last verified revision and branch, completed user objective, deliberate exclusions, current local changes, exact checks and failures, runtime state, blockers and next executable step. Link new decisions and move finished roadmap items into progress. Record only synthetic examples, never tokens, raw logs or private data.
