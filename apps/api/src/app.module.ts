import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
  databaseOptions,
  WorkflowEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { HealthController } from "./health.controller";
import { RunQueueService } from "./queue/run-queue.service";
import { ExecutionEngineService } from "./workflows/execution-engine.service";
import { PlaygroundController } from "./workflows/playground.controller";
import { RunTransitionsService } from "./workflows/run-transitions.service";
import { SavedPlaygroundController } from "./workflows/saved-playground.controller";
import { WorkflowsController } from "./workflows/workflows.controller";
import { WorkflowsService } from "./workflows/workflows.service";

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...databaseOptions(),
        retryAttempts: 1,
      }),
    }),
    TypeOrmModule.forFeature([WorkflowEntity, WorkflowRunEntity]),
  ],
  controllers: [
    HealthController,
    WorkflowsController,
    PlaygroundController,
    SavedPlaygroundController,
  ],
  providers: [
    WorkflowsService,
    RunTransitionsService,
    ExecutionEngineService,
    RunQueueService,
  ],
})
export class AppModule {}
