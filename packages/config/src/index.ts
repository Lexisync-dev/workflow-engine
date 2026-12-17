import { existsSync } from "node:fs";
import { resolve } from "node:path";

const envFile = resolve(__dirname, "../../../.env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

function positiveInteger(name: string, raw: string, max: number) {
  if (!/^[1-9]\d*$/.test(raw) || Number(raw) > max)
    throw new Error(`Invalid ${name}. Expected an integer from 1 to ${max}.`);
  return Number(raw);
}

export function workerConcurrency(raw = process.env.WORKER_CONCURRENCY ?? "4") {
  return positiveInteger("WORKER_CONCURRENCY", raw, 1024);
}

export function redisConnection() {
  return {
    host: process.env.REDIS_HOST ?? "127.0.0.1",
    port: positiveInteger(
      "REDIS_PORT",
      process.env.REDIS_PORT ?? "6379",
      65535,
    ),
    password: process.env.REDIS_PASSWORD || undefined,
  };
}

export function apiConfig() {
  return {
    host: process.env.API_HOST ?? "127.0.0.1",
    port: positiveInteger("API_PORT", process.env.API_PORT ?? "3001", 65535),
  };
}
export function postgresConfig() {
  const password = process.env.POSTGRES_PASSWORD;
  if (!password)
    throw new Error("Set POSTGRES_PASSWORD in the root .env file.");
  return {
    host: process.env.POSTGRES_HOST ?? "127.0.0.1",
    port: positiveInteger(
      "POSTGRES_PORT",
      process.env.POSTGRES_PORT ?? "5433",
      65535,
    ),
    username: process.env.POSTGRES_USER ?? "workflow",
    password,
    database: process.env.POSTGRES_DB ?? "workflow",
  };
}

export function accessConfig(env = process.env) {
  const mode =
    env.WORKFLOW_ENV ??
    (env.NODE_ENV === "production" ? "production" : "local");
  if (mode !== "local" && mode !== "production")
    throw new Error("Invalid WORKFLOW_ENV.");
  if (mode === "local") return { production: false as const };
  const write = env.WORKFLOW_TOKEN;
  const read = env.WORKFLOW_READ_TOKEN || undefined;
  const valid = (token: string) => /^[\x21-\x7e]{32,256}$/.test(token);
  if (!write || !valid(write) || (read && (!valid(read) || read === write)))
    throw new Error(
      "Production requires distinct workflow tokens of 32–256 printable non-space ASCII characters.",
    );
  return { production: true as const, write, read };
}

export function executionConfig(env = process.env) {
  const mode = env.EXECUTION_MODE ?? "queue";
  if (mode !== "queue" && mode !== "in-process")
    throw new Error("Invalid EXECUTION_MODE. Use queue or in-process.");
  return {
    mode,
    timeoutMs: positiveInteger(
      "RUN_TIMEOUT_MS",
      env.RUN_TIMEOUT_MS ?? "300000",
      86400000,
    ),
  };
}
