import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Workflow, WorkflowInput } from "@workflow/contracts";
import { type EntityManager, IsNull, Not, type Repository } from "typeorm";
import { LOCAL_WORKSPACE_ID } from "../database/workspace.entity";
import { insertPrompts, insertWorkflow, readPrompts } from "./prompt-graph";
import {
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "./workflow.entity";

function validate(body: unknown, current?: Workflow): Required<WorkflowInput> {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !Object.keys(body).length ||
    Object.keys(body).some((k) => !["name", "description", "steps"].includes(k))
  ) {
    throw new BadRequestException("Provide name, description, or steps only.");
  }
  const {
    name = current?.name,
    description = current?.description ?? "",
    steps = current?.steps ?? [],
  } = body as WorkflowInput;
  if (typeof name !== "string" || !name.trim() || name.length > 120)
    throw new BadRequestException("Enter a workflow name of 1–120 characters.");
  if (typeof description !== "string" || description.length > 1000)
    throw new BadRequestException(
      "Description must be text up to 1,000 characters.",
    );
  if (
    !Array.isArray(steps) ||
    steps.length > 50 ||
    steps.some((s) => typeof s !== "string" || !s.trim() || s.length > 4000)
  )
    throw new BadRequestException(
      "Use up to 50 nonempty prompts of at most 4,000 characters each.",
    );
  return {
    name: name.trim(),
    description: description.trim(),
    steps: steps.map((s) => s.trim()),
  };
}

const local = {
  isPlayground: false,
  workspaceId: LOCAL_WORKSPACE_ID,
  archivedAt: IsNull(),
};

function present(row: WorkflowEntity): Workflow {
  const { id, name, description, createdAt, updatedAt } = row;
  const version = row.versions[0];
  if (!version) throw new ConflictException("Missing workflow version.");
  return {
    id,
    name,
    description,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    steps: readPrompts(version),
  };
}

function currentQuery(manager: EntityManager) {
  return manager
    .createQueryBuilder(WorkflowEntity, "w")
    .innerJoinAndSelect(
      "w.versions",
      "v",
      `v.version_no = (SELECT version_no FROM workflow_versions WHERE workflow_id=w.id ORDER BY published_at IS NULL DESC, version_no DESC LIMIT 1)`,
    )
    .leftJoinAndSelect("v.nodes", "n")
    .leftJoinAndSelect("n.outgoing", "edge")
    .where(local);
}

async function lockedWorkflow(manager: EntityManager, id: string) {
  const row = await manager.findOne(WorkflowEntity, {
    where: { ...local, id },
    lock: { mode: "pessimistic_write" },
  });
  if (!row) throw new NotFoundException("Workflow not found.");
  const workflow = await currentQuery(manager)
    .andWhere("w.id = :id", { id })
    .getOne();
  if (!workflow) throw new ConflictException("Missing workflow version.");
  return workflow;
}

@Injectable()
export class WorkflowsService {
  constructor(
    @InjectRepository(WorkflowEntity)
    private readonly workflows: Repository<WorkflowEntity>,
  ) {}

  async list() {
    const rows = await currentQuery(this.workflows.manager)
      .orderBy("w.updatedAt", "DESC")
      .addOrderBy("w.id", "DESC")
      .getMany();
    // The legacy library can only display linear prompt graphs.
    return rows.flatMap((row) => {
      try {
        return [present(row)];
      } catch (error) {
        if (error instanceof ConflictException) return [];
        throw error;
      }
    });
  }

  async get(id: string) {
    const row = await currentQuery(this.workflows.manager)
      .andWhere("w.id = :id", { id })
      .getOne();
    if (!row) throw new NotFoundException("Workflow not found.");
    return present(row);
  }

  async create(body: unknown) {
    const now = new Date().toISOString();
    const workflow = {
      ...validate(body),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    const inserted = await this.workflows.manager.transaction((manager) =>
      insertWorkflow(manager, workflow),
    );
    if (!inserted) throw new ConflictException("Workflow ID already exists.");
    return workflow;
  }

  async update(id: string, body: unknown) {
    return this.workflows.manager.transaction(async (manager) => {
      const row = await lockedWorkflow(manager, id);
      const current = present(row);
      const { name, description, steps } = validate(body, current);
      const updatedAt = new Date();
      const version = row.versions[0];
      if (JSON.stringify(steps) !== JSON.stringify(current.steps)) {
        if (version.publishedAt)
          throw new ConflictException(
            "Create a draft before editing a published workflow.",
          );
        await manager.delete(WorkflowNodeEntity, { versionId: version.id });
        await insertPrompts(manager, version.id, steps);
      }
      await manager.update(WorkflowEntity, id, {
        name,
        description,
        updatedAt,
      });
      return {
        ...current,
        name,
        description,
        steps,
        updatedAt: updatedAt.toISOString(),
      };
    });
  }

  async remove(id: string) {
    await this.workflows.manager.transaction(async (manager) => {
      const row = await lockedWorkflow(manager, id);
      if (
        await manager.existsBy(WorkflowVersionEntity, {
          workflowId: id,
          publishedAt: Not(IsNull()),
        })
      ) {
        throw new ConflictException(
          "Cannot delete a workflow with published versions.",
        );
      }
      present(row);
      await manager.delete(WorkflowEntity, id);
    });
  }
}
