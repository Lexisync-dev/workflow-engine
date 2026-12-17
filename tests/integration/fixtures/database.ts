import { afterAll, beforeAll } from "bun:test";
import { databaseOptions } from "@workflow/database";
import { DataSource } from "typeorm";
export function useTestDatabase() {
  const original = process.env.POSTGRES_DB;
  const name = `workflow_test_${crypto.randomUUID().replaceAll("-", "")}`;
  let admin: DataSource;
  let created = false;
  beforeAll(async () => {
    admin = await new DataSource({
      ...databaseOptions(),
      migrationsRun: false,
    }).initialize();
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    process.env.POSTGRES_DB = name;
  });
  afterAll(async () => {
    if (original === undefined) delete process.env.POSTGRES_DB;
    else process.env.POSTGRES_DB = original;
    if (!admin?.isInitialized) return;
    try {
      if (created) await admin.query(`DROP DATABASE "${name}"`);
    } finally {
      await admin.destroy();
    }
  });
}
