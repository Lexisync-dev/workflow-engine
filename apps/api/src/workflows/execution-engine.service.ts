import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { WorkflowRuntime } from "@workflow/engine";
import type { Repository } from "typeorm";
import { WorkflowRunEntity } from "./run.entity";
import { TypeOrmExecutionStore } from "./typeorm-execution-store";

@Injectable()
export class ExecutionEngineService extends WorkflowRuntime<WorkflowRunEntity> {
  constructor(
    @InjectRepository(WorkflowRunEntity) runs: Repository<WorkflowRunEntity>,
  ) {
    super(new TypeOrmExecutionStore(runs));
  }
}
