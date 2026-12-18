# Repository instructions

This is a graph workflow automation platform. The shared objective is an editable, durable automation system with optional AI integrations. Preserve the general-purpose engine and single-workspace behavior unless the task changes them.

## Start a session

1. Read [the handoff](docs/HANDOFF.md) and [project context](docs/PROJECT_CONTEXT.md). Check `git status -sb`, `git log -5 --oneline` and the current branch before editing. Preserve unrelated modifications, deletions and untracked files. A historical handoff is a snapshot, never a reason to reset a checkout.
2. Use [architecture and contracts](docs/ARCHITECTURE.md) for owners, execution invariants, database and routes. Check [progress](docs/PROGRESS.md), [decisions](docs/DECISIONS.md) and [roadmap](docs/ROADMAP.md) before treating a proposal as implemented or an old problem as open.
3. Inspect the affected source, tests, migrations and nearest instructions. For web work, read [apps/web/AGENTS.md](apps/web/AGENTS.md) and the relevant installed Next.js guides before editing. Do not edit generated Next.js guidance.
4. Follow the user's current task. Keep changes scoped. **Never use the `codex/` prefix for new branches.** Use a descriptive kebab-case name such as `workflow-expressions`. Do not commit, publish, push, merge, change deployment mode or replace a running stack just because an earlier session did so.

## Code boundaries

- Use Bun workspaces, the pinned lockfile, Turbo tasks and shared TypeScript configs. Use public `@workflow/*` entry points and direct `workspace:*` dependencies. No application imports from other apps except the integration-test workspace. No package imports application code.
- Review [boundary rules](scripts/check-boundaries.mjs) and [container packaging](scripts/container-files.mjs) for new packages. Browser imports must stay browser-safe transitively. Keep TypeORM, queues, secrets and executor implementations on the server.
- Follow [API naming](apps/api/README.md#naming-conventions). Use kebab-case module files, role suffixes, PascalCase classes, camelCase verbs and precise IDs. Keep controllers thin. Use PascalCase React component files, `useX` hooks and feature-local CSS modules. Format with Biome. Prefer the conventions of the neighboring tests.
- Change shared types, contracts, runtime validation, UI, persistence and tests together when applicable. See [adding a node](docs/development/README.md#adding-a-node). Preserve published configurations, including existing values without `valueMode`.
- Never mutate published graphs or bypass run transitions. Use the FSM, transaction store and lease ownership checks. Treat preview, retry and replay as separate opt-ins. Never assume an external operation can be rolled back or executed exactly once.
- Do not evaluate workflow text as JavaScript. Keep data, credentials and operational telemetry separate. Never print or commit secrets, raw auth headers, personal payloads, database dumps or populated environment files. Use placeholders and synthetic fixtures.
- Add and register migrations explicitly. Keep `synchronize: false`. Never run tests against production, flush shared Redis, drop a user's database or discard named volumes. Check the active environment before running commands.

## Verify and maintain memory

Use the [verification matrix](docs/PROJECT_CONTEXT.md#verification-matrix). Run relevant checks and report what actually ran. Distinguish cached checks, isolated integration tests and live worker tests. Use `git diff --check` and review `git status --short` including new files. Stage only task files when asked to commit.

For substantive handoffs, update the affected documents in the same change. Replace the current snapshot in HANDOFF, move finished tasks from ROADMAP to PROGRESS, append consequential decisions with their reasons, and correct architecture or setup changes at the source. Record the date, last verified code revision, remaining local state, evidence, blockers and first next action. A documentation commit can point to the preceding code revision. Link detailed guides instead of copying outdated instructions. Never depend on private chat history or machine-specific paths.
