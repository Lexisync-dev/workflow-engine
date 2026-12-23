import { postgresConfig } from "@workflow/config";
import { CredentialEntity } from "./entities/credential.entity";
import { LoopBatchEntity } from "./entities/loop-batch.entity";
import { NodeAttemptEntity } from "./entities/node-attempt.entity";
import { WorkflowRunTransitionEntity } from "./entities/run-transition.entity";
import { UserEntity } from "./entities/user.entity";
import { WorkflowEntity } from "./entities/workflow.entity";
import { WorkflowEdgeEntity } from "./entities/workflow-edge.entity";
import { WorkflowErrorHandlerEntity } from "./entities/workflow-error-handler.entity";
import { WorkflowNodeEntity } from "./entities/workflow-node.entity";
import { WorkflowRunEntity } from "./entities/workflow-run.entity";
import {
  ScheduleOccurrenceEntity,
  WorkflowScheduleEntity,
} from "./entities/workflow-schedule.entity";
import { WorkflowTriggerEntity } from "./entities/workflow-trigger.entity";
import { WorkflowTriggerEventEntity } from "./entities/workflow-trigger-event.entity";
import { WorkflowVersionEntity } from "./entities/workflow-version.entity";
import { WorkspaceEntity } from "./entities/workspace.entity";
import { WorkspaceMemberEntity } from "./entities/workspace-member.entity";
import { InitialWorkflows1797434000000 } from "./migrations/1797434000000-initial-workflows";
import { WorkflowGraph1797438000000 } from "./migrations/1797438000000-workflow-graph";
import { RunTransitions1797456000000 } from "./migrations/1797456000000-run-transitions";
import { WorkerLeases1797460000000 } from "./migrations/1797460000000-worker-leases";
import { Playground1797470000000 } from "./migrations/1797470000000-playground";
import { RunRetries1797480000000 } from "./migrations/1797480000000-run-retries";
import { RunReruns1797490000000 } from "./migrations/1797490000000-run-reruns";
import { CanvasAnnotations1797500000000 } from "./migrations/1797500000000-canvas-annotations";
import { Credentials1797510000000 } from "./migrations/1797510000000-credentials";
import { Webhooks1797520000000 } from "./migrations/1797520000000-webhooks";
import { Schedules1797530000000 } from "./migrations/1797530000000-schedules";
import { LoopBatches1797540000000 } from "./migrations/1797540000000-loop-batches";
import { DurableWait1797550000000 } from "./migrations/1797550000000-durable-wait";
import { ErrorHandlers1797560000000 } from "./migrations/1797560000000-error-handlers";
import { WorkflowOrganization1797570000000 } from "./migrations/1797570000000-workflow-organization";
import { RunBreakpoints1797580000000 } from "./migrations/1797580000000-run-breakpoints";
import { Step1797590000000 } from "./migrations/1797590000000-step";
import { Templates1797600000000 } from "./migrations/1797600000000-templates";
import { Debug1797610000000 } from "./migrations/1797610000000-debug";
export function databaseOptions() {
  return {
    ...postgresConfig(),
    type: "postgres" as const,
    connectTimeoutMS: 5000,
    installExtensions: false,
    uuidExtension: "pgcrypto" as const,
    entities: [
      UserEntity,
      WorkspaceEntity,
      CredentialEntity,
      WorkflowTriggerEntity,
      WorkflowScheduleEntity,
      ScheduleOccurrenceEntity,
      WorkflowTriggerEventEntity,
      WorkspaceMemberEntity,
      WorkflowEntity,
      WorkflowErrorHandlerEntity,
      WorkflowVersionEntity,
      WorkflowNodeEntity,
      WorkflowEdgeEntity,
      WorkflowRunEntity,
      WorkflowRunTransitionEntity,
      NodeAttemptEntity,
      LoopBatchEntity,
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
      CanvasAnnotations1797500000000,
      Credentials1797510000000,
      Webhooks1797520000000,
      Schedules1797530000000,
      LoopBatches1797540000000,
      DurableWait1797550000000,
      ErrorHandlers1797560000000,
      WorkflowOrganization1797570000000,
      RunBreakpoints1797580000000,
      Step1797590000000,
      Templates1797600000000,
      Debug1797610000000,
    ],
    migrationsRun: true,
  };
}
