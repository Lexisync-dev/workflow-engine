import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { TypeOrmExecutionStore, WorkflowRunEntity } from "@workflow/database";
import { WorkflowRuntime } from "@workflow/engine";
import type { Repository } from "typeorm";

@Injectable()
export class ExecutionEngineService extends WorkflowRuntime<WorkflowRunEntity> {
  constructor(
    @InjectRepository(WorkflowRunEntity) runs: Repository<WorkflowRunEntity>,
  ) {
    super(new TypeOrmExecutionStore(runs));
  }
}
