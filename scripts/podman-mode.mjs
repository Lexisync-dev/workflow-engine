import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { accessConfig } from "../packages/config/src/index.ts";

const mode = process.argv[2];
if (!["local", "production"].includes(mode))
  throw new Error("Choose local or production.");

const env = { ...process.env, WORKFLOW_ENV: mode };
const access = accessConfig(env);
if (access.production) {
  const password = env.GRAFANA_ADMIN_PASSWORD;
  if (
    !password ||
    password.length < 32 ||
    password === access.write ||
    password === access.read
  )
    throw new Error(
      "Set a separate GRAFANA_ADMIN_PASSWORD of at least 32 characters.",
    );
}

const file = ".env";
const previous = readFileSync(file, "utf8");
const setting =
  /^([ \t]*(?:export[ \t]+)?WORKFLOW_ENV[ \t]*=[ \t]*)(?:[^#\s]*)(.*)$/gm;
const next = setting.test(previous)
  ? previous.replace(setting, `$1${mode}$2`)
  : `${previous.trimEnd()}\nWORKFLOW_ENV=${mode}\n`;

const result = Bun.spawnSync(
  [
    "./scripts/podman.sh",
    "up",
    "-d",
    "--no-build",
    "--wait",
    "--wait-timeout",
    "120",
  ],
  { env, stdout: "inherit", stderr: "inherit" },
);
if (!result.success) {
  console.error(
    "Podman switch failed. Check bun run podman:ps. The .env file is unchanged.",
  );
  process.exit(result.exitCode || 1);
}

if (next !== previous) {
  if (readFileSync(file, "utf8") !== previous)
    throw new Error(
      "The stack switched but .env changed during startup. Mode was not saved.",
    );
  const temp = `.env.mode-${process.pid}`;
  writeFileSync(temp, next, { mode: 0o600, flag: "wx" });
  renameSync(temp, file);
}
console.log(`Podman is running in ${mode} mode.`);
