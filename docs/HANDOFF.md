# Session handoff

**Snapshot taken 2026-12-18.** Phase 1 is on `frontend-workflow-library`, based on `b748162`. The previous application revision was `e0f3215`. Check the current branch and status before editing.

## Resume in five minutes

1. Read [AGENTS.md](../AGENTS.md) and [project context](PROJECT_CONTEXT.md). Run the read-only checks below. Compare HEAD with this snapshot. If the branch or files have changed, use current user intent and source first.
2. Read [progress and defects](PROGRESS.md), [decisions](DECISIONS.md), [system contracts](ARCHITECTURE.md) and [roadmap](ROADMAP.md). Existing in-depth guides live under [architecture](architecture/README.md), [development](development/README.md), [database](database/README.md) and [execution engine](execution-engine/README.md).
3. For an expression task, open [the package guide](../packages/expressions/README.md), [parser](../packages/expressions/src/parser.ts), [evaluator](../packages/expressions/src/index.ts), [editor](../apps/web/features/workflow-editor/components/ExpressionField.tsx) and [end-to-end fixture](../tests/integration/expressions.test.ts). Check local setup before executing database or network tests.

```sh
git status -sb
git log -5 --oneline --decorate
git diff --stat
git diff --cached --stat
git log --oneline e0f3215..HEAD
```

## Exact stopping point

[Frontend phase 1](FRONTEND_PLAN.md) is implemented locally. The new library, quick starts and blank creation route reuse the existing API and editor. The design direction is Material 3 with shadcn/ui.

Four branches were renamed locally and on GitHub without changing their tips. Their current names are `restructure-codebase`, `workflow-execution-engine`, `workflow-expressions` and `workflow-run-transition-history`. Use descriptive kebab-case names for new branches and follow the branch rule in [AGENTS.md](../AGENTS.md).

Three unrelated local changes were present during frontend planning.

- `Phases.md` is an untracked platform checklist. It predates the current status of expressions and is separate from frontend delivery phases. Preserve it.

- `apps/api/reminder.md` was deleted locally but still tracked at the baseline. Its earlier reliability checklist is available via Git history. Leave the deletion alone.
- `future.md` was an untracked user note. It raises a possible V8-based expression backend and a separate browser-preview question. It may be absent on a fresh clone. The substance is preserved in [the roadmap](ROADMAP.md#1-finish-the-expression-editing-experience). Leave the file alone.

Never stage these incidentally. No application secrets or environment values are required to read this handoff. Do not copy a populated environment between machines. A new checkout needs its own local configuration.

## Phase 1 verification

- All 11 web tests passed with local sockets enabled. Sandbox restrictions prevented three Bun mock servers from listening on the first attempt. All 19 workspace type checks passed, including 17 cache hits. Boundary checks, targeted Biome checks and the Next production build passed.
- Browser checks covered desktop and mobile library views, search, blank creation, manual trigger, reload, first save, library refresh and switching to a different saved workflow. One unpublished local draft named `Library smoke test` was created. No live worker execution was needed. Legacy recovery was covered with test fixtures. The subsequent local Podman rebuild started all ten services. The library and creation routes returned HTTP 200, and execution links matched all six workflows returned by the API.

## Earlier environment and evidence

- The local Podman stack was rebuilt with the expression changes before merging. A read-only check at handoff found all ten services running. API, web, Grafana, PostgreSQL and Redis reported healthy. The API's local OpenAPI route responded. This does not guarantee future service health. Check `bun run podman:ps` first. Use `bun run podman:up` when a rebuild is wanted. Mode-switch commands reuse old images.
- PostgreSQL catalog inspection showed 11 app tables, TypeORM tracking tables and all 7 registered migrations. OpenAPI exposed 15 paths and 17 operations. See [the schema](ARCHITECTURE.md#postgresql-schema) and [HTTP contracts](ARCHITECTURE.md#http-contracts).
- Earlier browser smoke test used a local workflow named **Expressions E2E • Order routing**. A total of 240 and threshold 150 selected Priority. Changing only the threshold to 300 on rerun selected Standard. The priority value combined an upstream customer field, current total and execution ID. The test also verified a function call was rejected. This local record is optional and may not exist elsewhere. Do not depend on its IDs or edit it without permission.
- To reproduce from scratch, follow [the sample](../packages/expressions/README.md#try-it-in-the-playground). Verify a total of 24, distinct execution IDs across runs and a durable history entry only for the published run. Use a separate test draft. For a repeatable integration test use `cd tests/integration && bun test expressions.test.ts` with test database prerequisites.
- Prior implementation verification included all 94 tests, 19 workspace typechecks and production builds. During this documentation pass the following fast checks passed 24 tests. These three files do not need a live database.

```sh
bun test packages/expressions/tests packages/engine/tests apps/web/tests/playground.test.mjs
```

## First next action

Start [phase 2](FRONTEND_PLAN.md#next-implementation-task) with the editor action bar and version state. Preserve local recovery, published-version safety and existing API routes.

## Refresh this file at the next stopping point

Replace this snapshot with the new date, last verified revision and branch, completed user objective, deliberate exclusions, current local changes, exact checks and failures, runtime state, blockers and next executable step. Link new decisions and move finished roadmap items into progress. Record only synthetic examples, never tokens, raw logs or private data.
