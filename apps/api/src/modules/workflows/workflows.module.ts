import { Module } from "@nestjs/common";
import { WorkflowDraftService } from "./services/workflow-draft.service";
import { WorkflowPublicationService } from "./services/workflow-publication.service";
import { WorkflowsController } from "./workflows.controller";
import { WorkflowsService } from "./workflows.service";
@Module({
  controllers: [WorkflowsController],
  providers: [
    WorkflowsService,
    WorkflowDraftService,
    WorkflowPublicationService,
  ],
})
export class WorkflowsModule {}
