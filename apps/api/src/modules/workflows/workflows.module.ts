import { Module } from "@nestjs/common";
import { DraftService } from "./services/draft.service";
import { PublicationService } from "./services/publication.service";
import { WorkflowsController } from "./workflows.controller";
import { WorkflowsService } from "./workflows.service";
@Module({
  controllers: [WorkflowsController],
  providers: [WorkflowsService, DraftService, PublicationService],
})
export class WorkflowsModule {}
