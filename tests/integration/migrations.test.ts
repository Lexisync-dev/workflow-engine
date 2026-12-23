import "reflect-metadata";
import { expect, test } from "bun:test";
import { join } from "node:path";
import {
  CanvasAnnotations1797500000000,
  Credentials1797510000000,
  Debug1797610000000,
  DurableWait1797550000000,
  databaseOptions,
  ErrorHandlers1797560000000,
  findWorkflow,
  InitialWorkflows1797434000000,
  LoopBatches1797540000000,
  NodeAttemptEntity,
  Playground1797470000000,
  RunBreakpoints1797580000000,
  RunReruns1797490000000,
  RunRetries1797480000000,
  RunTransitions1797456000000,
  Schedules1797530000000,
  Step1797590000000,
  Templates1797600000000,
  Webhooks1797520000000,
  WorkerLeases1797460000000,
  WorkflowEntity,
  WorkflowGraph1797438000000,
  WorkflowOrganization1797570000000,
  WorkspaceEntity,
} from "@workflow/database";
import { DataSource } from "typeorm";
import { useTestDatabase } from "./fixtures/database";
import { insertWorkflow } from "./fixtures/historical-graph";

useTestDatabase();
test("legacy prompts become drafts, published graphs preserve run history", async () => {
  const ds = await new DataSource({
    ...databaseOptions(),
    migrationsRun: false,
  }).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    await runner.query("CREATE SCHEMA migration_test");
    await runner.query("SET LOCAL search_path = migration_test");
    await new InitialWorkflows1797434000000().up(runner);
    const sql = (file: string) =>
      Bun.file(join(__dirname, "../../docs/database", file)).text();
    await runner.query(await sql("fixture.sql"));
    await new WorkflowGraph1797438000000().up(runner);
    await new Playground1797470000000().up(runner);
    await new RunRetries1797480000000().up(runner);
    await new RunReruns1797490000000().up(runner);
    const annotations = new CanvasAnnotations1797500000000();
    await annotations.up(runner);
    expect(
      await runner.query(
        "SELECT id FROM workflow_versions WHERE annotations <> '[]'::jsonb",
      ),
    ).toEqual([]);
    await annotations.down(runner);
    const credentials = new Credentials1797510000000();
    await credentials.up(runner);
    await credentials.down(runner);
    await credentials.up(runner);
    const webhooks = new Webhooks1797520000000();
    await webhooks.up(runner);
    await webhooks.down(runner);
    await webhooks.up(runner);
    const loops = new LoopBatches1797540000000();
    await loops.up(runner);
    await loops.down(runner);
    await loops.up(runner);
    const schedules = new Schedules1797530000000();
    await schedules.up(runner);
    await schedules.down(runner);
    await schedules.up(runner);
    await annotations.up(runner);
    await runner.query(await sql("check.sql"));
    const migration = new RunTransitions1797456000000();
    await migration.up(runner);
    expect(
      await runner.query("SELECT * FROM workflow_run_transitions"),
    ).toEqual([]);
    await migration.down(runner);
    await migration.up(runner);
    const leases = new WorkerLeases1797460000000();
    await leases.up(runner);
    expect(
      await runner.query(
        "SELECT worker_token,lease_until,recovery_count FROM workflow_runs",
      ),
    ).toEqual([{ worker_token: null, lease_until: null, recovery_count: 0 }]);
    await leases.down(runner);
    await leases.up(runner);
    const waits = new DurableWait1797550000000();
    await waits.up(runner);
    await waits.down(runner);
    await waits.up(runner);
    const organization = new WorkflowOrganization1797570000000();
    await organization.up(runner);
    await organization.down(runner);
    await organization.up(runner);
    const handlers = new ErrorHandlers1797560000000();
    await handlers.up(runner);
    await handlers.down(runner);
    await handlers.up(runner);
    const breakpoints = new RunBreakpoints1797580000000();
    await breakpoints.up(runner);
    await breakpoints.down(runner);
    await breakpoints.up(runner);
    const step = new Step1797590000000();
    await step.up(runner);
    await step.down(runner);
    await step.up(runner);
    const templates = new Templates1797600000000();
    await templates.up(runner);
    await templates.down(runner);
    await templates.up(runner);
    const debug = new Debug1797610000000();
    await debug.up(runner);
    await debug.down(runner);
    await debug.up(runner);
    const attempts = await runner.manager.find(NodeAttemptEntity, {
      relations: { run: { version: true }, node: true },
      order: { attempt: "ASC" },
    });
    expect(attempts.map((a) => a.status)).toEqual(["failed", "succeeded"]);
    expect(attempts[0].node.versionId).toEqual(attempts[0].run.version.id);
    expect(attempts[0].run.version.published).toBe(true);
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("workflow lookup excludes other workspaces", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  const runner = ds.createQueryRunner();
  try {
    await runner.startTransaction();
    const manager = runner.manager;
    const now = new Date().toISOString();
    const input = {
      id: crypto.randomUUID(),
      name: "Imported",
      description: "",
      steps: ["a", "b"],
      createdAt: now,
      updatedAt: now,
    };
    expect(await insertWorkflow(manager, input)).toBe(true);
    expect(await insertWorkflow(manager, input)).toBe(false);
    await manager.update(WorkflowEntity, input.id, { isPlayground: true });
    expect(await findWorkflow(manager, input.id, false)).toBeTruthy();
    const space = await manager.save(WorkspaceEntity, { name: "Private" });
    await manager.update(WorkflowEntity, input.id, { workspaceId: space.id });
    expect(await findWorkflow(manager, input.id, false)).toBeNull();
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await ds.destroy();
  }
});

test("documented schema inspection matches the fully migrated database", async () => {
  const ds = await new DataSource(databaseOptions()).initialize();
  try {
    expect(await ds.showMigrations()).toBe(false);
    const sql = await Bun.file(
      join(__dirname, "../../docs/database/schema.sql"),
    ).text();
    const [columns, constraints, indexes, triggers] = await Promise.all(
      sql
        .split(";")
        .filter((s) => s.trim())
        .map((statement) => ds.query(statement)),
    );
    const actual = new Set(
      columns.map(
        (c: { table_name: string; column_name: string }) =>
          `${c.table_name}.${c.column_name}`,
      ),
    );
    for (const entity of ds.entityMetadatas) {
      for (const column of entity.columns)
        expect(actual.has(`${entity.tableName}.${column.databaseName}`)).toBe(
          true,
        );
    }
    expect(actual.has("reused_node_outputs.source_run_id")).toBe(true);
    expect(
      constraints.map((c: { constraint_name: string }) => c.constraint_name),
    ).toContain("retry_pair");
    const names = indexes.map((i: { indexname: string }) => i.indexname);
    for (const index of [
      "one_draft",
      "one_active_retry",
      "pending_runs",
      "pending_occurrences",
      "due_schedules",
      "due_waits",
      "pending_error_runs",
      "expiring_worker_runs",
      "run_transition_history",
    ])
      expect(names).toContain(index);
    expect(
      new Set(triggers.map((t: { trigger_name: string }) => t.trigger_name)),
    ).toEqual(
      new Set([
        "guard_nodes",
        "guard_edges",
        "guard_version",
        "guard_annotations",
      ]),
    );
  } finally {
    await ds.destroy();
  }
});
