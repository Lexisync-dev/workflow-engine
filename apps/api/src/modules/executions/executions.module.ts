import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { WorkflowRunEntity } from "@workflow/database";
import { InProcessRunner } from "../../infrastructure/queue/in-process-runner";
import { RunQueueService } from "../../infrastructure/queue/run-queue.service";
import { ExecutionsController } from "./executions.controller";
import { ExecutionsService } from "./executions.service";
import { PlaygroundController } from "./playground.controller";
import { CancellationService } from "./services/cancellation.service";
import { ExecutionEngineService } from "./services/execution-engine.service";
import { PreviewService } from "./services/preview.service";
import { RerunService } from "./services/rerun.service";
import { RunTransitionsService } from "./services/run-transitions.service";
@Module({
  imports: [TypeOrmModule.forFeature([WorkflowRunEntity])],
  controllers: [ExecutionsController, PlaygroundController],
  providers: [
    InProcessRunner,
    CancellationService,
    RerunService,
    ExecutionsService,
    PreviewService,
    ExecutionEngineService,
    RunTransitionsService,
    RunQueueService,
  ],
})
export class ExecutionsModule {}
