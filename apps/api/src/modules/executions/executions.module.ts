import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { WorkflowRunEntity } from "@workflow/database";
import { InProcessRunnerService } from "../../infrastructure/queue/in-process-runner.service";
import { RunQueueService } from "../../infrastructure/queue/run-queue.service";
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
  controllers: [ExecutionsController, PlaygroundController],
  providers: [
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
