import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { databaseOptions } from "@workflow/database";
import { ExecutionsModule } from "./modules/executions/executions.module";
import { HealthController } from "./modules/health/health.controller";
import { LegacyPromptsModule } from "./modules/legacy-prompts/legacy-prompts.module";
import { NodesModule } from "./modules/nodes/nodes.module";
import { WorkflowsModule } from "./modules/workflows/workflows.module";
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...databaseOptions(),
        retryAttempts: 1,
      }),
    }),
    NodesModule,
    WorkflowsModule,
    LegacyPromptsModule,
    ExecutionsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
