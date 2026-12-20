import { databaseOptions, LOCAL_WORKSPACE_ID } from "@workflow/database";
import { DataSource } from "typeorm";
import { CredentialVault } from "./vault";

async function rewrap() {
  const db = new DataSource({ ...databaseOptions(), migrationsRun: false });
  const vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  await db.initialize();
  try {
    const count = await vault.rewrap();
    console.info(`Re-encrypted ${count} credentials.`);
  } finally {
    await db.destroy();
  }
}
rewrap().catch(() => {
  console.error(
    "Credential rotation could not be confirmed. Keep all keys and check the database and key configuration.",
  );
  process.exitCode = 1;
});
