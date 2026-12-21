import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { WorkflowRunEntity } from "@workflow/database";
import { Webhooks } from "@workflow/triggers";
import { InProcessRunnerService } from "../../infrastructure/queue/in-process-runner.service";
import { RunQueueService } from "../../infrastructure/queue/run-queue.service";
import { ErrorTriggersController } from "../error-triggers/error-triggers.controller";
import { SchedulesController } from "../schedules/schedules.controller";
import { WebhooksController } from "../webhooks/webhooks.controller";
import { WebhookProvider } from "../webhooks/webhooks.provider";
import { ExecutionsController } from "./executions.controller";
import { ExecutionsService } from "./executions.service";
import { PlaygroundController } from "./playground.controller";
import { ExecutionEngineService } from "./services/execution-engine.service";
import { RunCancellationService } from "./services/run-cancellation.service";
import { RunTransitionsService } from "./services/run-transitions.service";
import { WorkflowPreviewService } from "./services/workflow-preview.service";
import { WorkflowRerunService } from "./services/workflow-rerun.service";
@Module({
  imports: [TypeOrmModule.forFeature([WorkflowRunEntity])],
  controllers: [
    SchedulesController,
    ErrorTriggersController,
    WebhooksController,
    ExecutionsController,
    PlaygroundController,
  ],
  providers: [
    { provide: Webhooks, useClass: WebhookProvider },
    InProcessRunnerService,
    RunCancellationService,
    WorkflowRerunService,
    ExecutionsService,
    WorkflowPreviewService,
    ExecutionEngineService,
    RunTransitionsService,
    RunQueueService,
  ],
})
export class ExecutionsModule {}
