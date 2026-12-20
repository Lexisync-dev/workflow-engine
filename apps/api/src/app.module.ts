import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { databaseOptions } from "@workflow/database";
import { CredentialsModule } from "./modules/credentials/credentials.module";
import { ExecutionsModule } from "./modules/executions/executions.module";
import { HealthController } from "./modules/health/health.controller";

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
    CredentialsModule,
    WorkflowsModule,

    ExecutionsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
