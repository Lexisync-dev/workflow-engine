import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { NodeAttemptEntity, WorkflowRunEntity } from "../workflows/run.entity";
import { WorkflowRunTransitionEntity } from "../workflows/run-transition.entity";
import {
  WorkflowEdgeEntity,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "../workflows/workflow.entity";
import { InitialWorkflows1797434000000 } from "./migrations/1797434000000-initial-workflows";
import { WorkflowGraph1797438000000 } from "./migrations/1797438000000-workflow-graph";
import { RunTransitions1797456000000 } from "./migrations/1797456000000-run-transitions";
import { WorkerLeases1797460000000 } from "./migrations/1797460000000-worker-leases";
import { Playground1797470000000 } from "./migrations/1797470000000-playground";
import { RunRetries1797480000000 } from "./migrations/1797480000000-run-retries";
import { RunReruns1797490000000 } from "./migrations/1797490000000-run-reruns";
import {
  UserEntity,
  WorkspaceEntity,
  WorkspaceMemberEntity,
} from "./workspace.entity";

const envFile = resolve(__dirname, "../../../../.env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

export function databaseOptions() {
  const password = process.env.POSTGRES_PASSWORD;
  if (!password)
    throw new Error("Set POSTGRES_PASSWORD in the root .env file.");
  return {
    type: "postgres" as const,
    connectTimeoutMS: 5000,
    host: process.env.POSTGRES_HOST ?? "127.0.0.1",
    port: Number(process.env.POSTGRES_PORT ?? 5433),
    username: process.env.POSTGRES_USER ?? "workflow",
    password,
    database: process.env.POSTGRES_DB ?? "workflow",
    installExtensions: false,
    uuidExtension: "pgcrypto" as const,
    entities: [
      UserEntity,
      WorkspaceEntity,
      WorkspaceMemberEntity,
      WorkflowEntity,
      WorkflowVersionEntity,
      WorkflowNodeEntity,
      WorkflowEdgeEntity,
      WorkflowRunEntity,
      WorkflowRunTransitionEntity,
      NodeAttemptEntity,
    ],
    synchronize: false,
    migrations: [
      InitialWorkflows1797434000000,
      WorkflowGraph1797438000000,
      RunTransitions1797456000000,
      WorkerLeases1797460000000,
      Playground1797470000000,
      RunRetries1797480000000,
      RunReruns1797490000000,
    ],
    migrationsRun: true,
  };
}
