import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from "@nestjs/common";
import {
  CredentialEntity,
  findWorkflow,
  readGraph,
  WorkflowVersionEntity,
} from "@workflow/database";
import { approvedTarget } from "@workflow/nodes";
import { httpTargets } from "@workflow/orchestrator";
import { requireWebhookCredential } from "@workflow/triggers";
import { DataSource, IsNull } from "typeorm";
import { getCurrentWorkflowVersion } from "../queries/workflow-version.query";
import { mapWorkflowVersion } from "../workflow.mapper";
import { validateGraph } from "../workflow.validation";

@Injectable()
export class WorkflowPublicationService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}
  publish(workflowId: string, revision: number) {
    return this.dataSource.transaction(async (manager) => {
      const { workflow, version } = await getCurrentWorkflowVersion(
        manager,
        workflowId,
        { revision },
      );
      if (version.publishedAt)
        throw new ConflictException("Already published.");
      const graph = await readGraph(manager, version.id);
      validateGraph(graph);
      const source = graph.nodes.find((n) => n.kind === "errorTrigger")?.config
        .sourceWorkflowId;
      if (
        source &&
        (source === workflowId || !(await findWorkflow(manager, source, false)))
      )
        throw new BadRequestException(
          "Choose another workflow as the failure source.",
        );
      const webhook = graph.nodes.find((n) => n.kind === "webhook");
      if (webhook)
        await requireWebhookCredential(
          manager,
          workflow.workspaceId,
          webhook.config.credentialId,
        );
      const requests = graph.nodes.filter(
        (node) => node.kind === "httpRequest",
      );
      if (requests.length) {
        const targets = httpTargets();
        for (const node of requests) {
          const target = approvedTarget(targets, node.config);
          if (!target)
            throw new BadRequestException(
              "Choose an approved HTTP method, endpoint and credential.",
            );
          if (
            target.kind &&
            (!process.env.WORKFLOW_CREDENTIAL_KEYS ||
              !(await manager.existsBy(CredentialEntity, {
                workspaceId: workflow.workspaceId,
                id: target.credentialId,
                kind: target.kind,
                revokedAt: IsNull(),
              })))
          )
            throw new BadRequestException(
              "The selected HTTP credential is unavailable.",
            );
        }
      }
      await manager.update(WorkflowVersionEntity, version.id, {
        publishedAt: () => "clock_timestamp()",
      });
      workflow.updatedAt = new Date();
      workflow.revision++;
      await manager.save(workflow);
      return { ...mapWorkflowVersion(workflow, version), published: true };
    });
  }
}
