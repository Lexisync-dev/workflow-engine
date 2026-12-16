import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { databaseOptions } from "./database/options";
import { HealthController } from "./health.controller";
import { WorkflowEntity } from "./workflows/workflow.entity";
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
    TypeOrmModule.forFeature([WorkflowEntity]),
  ],
  controllers: [HealthController, WorkflowsController],
  providers: [WorkflowsService],
})
export class AppModule {}
