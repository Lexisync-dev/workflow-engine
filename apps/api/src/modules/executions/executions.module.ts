import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { WorkflowRunEntity } from "@workflow/database";
import { ExecutionEngineService } from "./execution-engine.service";
import { ExecutionsController } from "./executions.controller";
import { ExecutionsService } from "./executions.service";
import { PlaygroundController } from "./playground.controller";
import { PreviewService } from "./preview.service";
import { RunQueueService } from "./run-queue.service";
import { RunTransitionsService } from "./run-transitions.service";
@Module({
  imports: [TypeOrmModule.forFeature([WorkflowRunEntity])],
  controllers: [ExecutionsController, PlaygroundController],
  providers: [
    ExecutionsService,
    PreviewService,
    ExecutionEngineService,
    RunTransitionsService,
    RunQueueService,
  ],
})
export class ExecutionsModule {}
