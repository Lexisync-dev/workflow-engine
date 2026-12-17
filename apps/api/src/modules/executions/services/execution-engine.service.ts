import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { WorkflowRunEntity } from "@workflow/database";
import { WorkflowOrchestrator } from "@workflow/orchestrator";
import type { Repository } from "typeorm";

@Injectable()
export class ExecutionEngineService extends WorkflowOrchestrator {
  constructor(
    @InjectRepository(WorkflowRunEntity) runs: Repository<WorkflowRunEntity>,
  ) {
    super(runs);
  }
}
