import "reflect-metadata";
import { Database } from "bun:sqlite";
import { resolve } from "node:path";
import type { Workflow } from "@workflow/contracts";
import { databaseOptions } from "@workflow/database";
import { DataSource } from "typeorm";
import { insertWorkflow } from "../../modules/legacy-prompts/prompt-graph";

async function main() {
  const filename =
    process.argv[2] ?? resolve(__dirname, "../../../workflows.sqlite");
  const sqlite = new Database(filename, { readonly: true });
  try {
    const rows = sqlite
      .query<Omit<Workflow, "steps"> & { steps: string }, []>(
        "SELECT id,name,description,steps,createdAt,updatedAt FROM workflows",
      )
      .all();
    const workflows = rows.map((row) => ({
      ...row,
      steps: JSON.parse(row.steps),
    }));
    if (!workflows.length) return console.log("No workflows to import.");
    const target = await new DataSource(databaseOptions()).initialize();
    try {
      const count = await target.transaction(async (manager) => {
        let imported = 0;
        for (const workflow of workflows) {
          if (await insertWorkflow(manager, workflow)) imported++;
        }
        return imported;
      });
      console.log(
        `Imported ${count} of ${rows.length} workflows. Existing IDs were skipped.`,
      );
    } finally {
      await target.destroy();
    }
  } finally {
    sqlite.close();
  }
}
void main();
