import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { WebhookAction, WebhookStatus } from "@workflow/contracts";
import { CredentialVault } from "@workflow/credentials";
import {
  CredentialEntity,
  findWorkflow,
  LOCAL_WORKSPACE_ID,
  latestVersion,
  WorkflowErrorHandlerEntity,
  WorkflowNodeEntity,
  WorkflowRunEntity,
  WorkflowScheduleEntity,
  WorkflowTriggerEntity,
  WorkflowTriggerEventEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { object, validCredentialId } from "@workflow/node-definitions";
import {
  type DataSource,
  type EntityManager,
  IsNull,
  LessThanOrEqual,
  Not,
} from "typeorm";
import { type Delivery, eventInput, WebhookError } from "./event";
import { WebhookReplies } from "./webhook-replies";

const cleared = {
  listenerId: null,
  listenerRevision: null,
  expiresAt: null,
  sample: null,
};
const missing = () => new WebhookError(404, "Webhook not found.");
const stale = () =>
  new WebhookError(
    409,
    "Workflow or webhook changed. Refresh before trying again.",
  );

export async function requireWebhookCredential(
  manager: EntityManager,
  workspaceId: string,
  id: unknown,
) {
  if (
    !process.env.WORKFLOW_CREDENTIAL_KEYS ||
    !validCredentialId(id) ||
    !(await manager.existsBy(CredentialEntity, {
      workspaceId,
      id: String(id),
      kind: "webhook",
      revokedAt: IsNull(),
    }))
  )
    throw new WebhookError(400, "Select an active webhook secret.");
}

async function status(
  manager: EntityManager,
  row: WorkflowTriggerEntity | null,
  revision: number,
  base: string,
): Promise<WebhookStatus> {
  const activeVersionId = row?.activeVersionId ?? null;
  const active = activeVersionId
    ? await manager.findOneBy(WorkflowVersionEntity, { id: activeVersionId })
    : null;
  const listener =
    row?.listenerRevision === revision &&
    row.expiresAt &&
    row.expiresAt.getTime() > Date.now()
      ? row
      : null;
  return {
    liveUrl: row ? `${base}/webhooks/live/${row.id}` : null,
    activeVersionId,
    activeVersionNo: active?.versionNo ?? null,
    testUrl: listener?.listenerId
      ? `${base}/webhooks/test/${listener.listenerId}`
      : null,
    expiresAt: listener?.expiresAt?.toISOString() ?? null,
    sample: (listener?.sample as WebhookStatus["sample"]) ?? null,
  };
}

export class Webhooks {
  private readonly vault: CredentialVault;
  readonly replies: WebhookReplies;
  constructor(
    private readonly db: DataSource,
    private readonly base: string,
  ) {
    this.replies = new WebhookReplies(db);
    this.vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  }
  async status(workflowId: string) {
    const manager = this.db.manager;
    const workflow = await findWorkflow(manager, workflowId, false);
    if (!workflow) throw missing();
    return status(
      manager,
      await manager.findOneBy(WorkflowTriggerEntity, { workflowId }),
      workflow.revision,
      this.base,
    );
  }
  async change(workflowId: string, request: WebhookAction) {
    return this.db.transaction(async (manager) => {
      const workflow = await findWorkflow(manager, workflowId, true);
      if (!workflow) throw missing();
      if (workflow.revision !== request.revision) throw stale();
      const existing = await manager.findOneBy(WorkflowTriggerEntity, {
        workflowId,
      });
      if ((existing?.activeVersionId ?? null) !== request.activeVersionId)
        throw stale();
      const row =
        existing ??
        manager.create(WorkflowTriggerEntity, {
          workflowId,
          activeVersionId: null,
          ...cleared,
        });
      if (request.action === "deactivate") row.activeVersionId = null;
      else if (request.action === "stop") Object.assign(row, cleared);
      else {
        const version = await latestVersion(manager, workflowId, true);
        const node = await manager.findOneBy(WorkflowNodeEntity, {
          versionId: version.id,
          kind: "webhook",
        });
        if (!node)
          throw new WebhookError(
            400,
            "Add a webhook trigger before continuing.",
          );
        await requireWebhookCredential(
          manager,
          workflow.workspaceId,
          node.config.credentialId,
        );
        if (request.action === "activate") {
          if (
            await manager.existsBy(WorkflowErrorHandlerEntity, { workflowId })
          )
            throw new WebhookError(409, "Deactivate the error trigger first.");
          if (!version.publishedAt)
            throw new WebhookError(409, "Publish before activating.");
          if (
            await manager.existsBy(WorkflowScheduleEntity, {
              workflowId,
              activeVersionId: Not(IsNull()),
            })
          )
            throw new WebhookError(409, "Deactivate the schedule first.");
          row.activeVersionId = version.id;
        } else {
          Object.assign(row, {
            listenerId: randomUUID(),
            listenerRevision: workflow.revision,
            expiresAt: new Date(Date.now() + 300000),
            sample: null,
          });
        }
      }
      await manager.save(row);
      return status(manager, row, workflow.revision, this.base);
    });
  }
  clearExpired() {
    return this.db
      .getRepository(WorkflowTriggerEntity)
      .update({ expiresAt: LessThanOrEqual(new Date()) }, cleared);
  }
  async receive(id: string, test: boolean, delivery: Delivery) {
    if (
      !delivery.secret ||
      delivery.secret.length < 32 ||
      delivery.secret.length > 4096
    )
      throw new WebhookError(401, "Webhook authentication failed.");
    return this.db.transaction(async (manager) => {
      const where = test ? { listenerId: id } : { id };
      const initial = await manager.findOneBy(WorkflowTriggerEntity, where);
      if (!initial) throw missing();
      // Use the workflow lock for saves, activation and delivery. Recheck after waiting.
      const workflow = await findWorkflow(manager, initial.workflowId, true);
      if (!workflow) throw missing();
      const row = await manager.findOne(WorkflowTriggerEntity, {
        where,
        lock: { mode: "pessimistic_write" },
      });
      if (!row) throw missing();
      if (
        test &&
        (row.listenerRevision !== workflow.revision ||
          !row.expiresAt ||
          row.expiresAt.getTime() <= Date.now() ||
          row.sample)
      )
        throw missing();
      const versionId = test
        ? (await latestVersion(manager, workflow.id, false)).id
        : row.activeVersionId;
      if (!versionId) throw missing();
      const node = await manager.findOneBy(WorkflowNodeEntity, {
        versionId,
        kind: "webhook",
      });
      if (!node || node.config.method !== delivery.method) throw missing();
      if (
        !(await this.vault.verifyWebhook(
          manager,
          String(node.config.credentialId),
          delivery.secret,
        ))
      )
        throw new WebhookError(401, "Webhook authentication failed.");
      const input = eventInput(delivery, test);
      if (test) {
        row.sample = input;
        await manager.save(row);
        return { test: true as const };
      }
      const responder = await manager.findOne(WorkflowNodeEntity, {
        where: { versionId, kind: "respondToWebhook" },
        select: { nodeKey: true },
      });
      const key = { triggerId: row.id, eventId: delivery.eventId };
      const prior = await manager.findOneBy(WorkflowTriggerEventEntity, key);
      if (prior) {
        const run = await manager.findOneByOrFail(WorkflowRunEntity, {
          id: prior.runId,
        });
        // A retry can have a new request ID. The first delivery's headers remain in history.
        if (
          !object(run.input) ||
          !isDeepStrictEqual({ ...run.input, headers: input.headers }, input)
        )
          throw new WebhookError(
            409,
            "Event ID already used with different input.",
          );
        return {
          test: false as const,
          runId: run.id,
          queued: run.status === "queued",
          duplicate: true,
          // A newly activated credential must never expose a previous version’s output.
          responseNode:
            run.versionId === versionId ? responder?.nodeKey : undefined,
        };
      }
      const run = await manager.save(
        manager.create(WorkflowRunEntity, {
          versionId,
          input,
          useRunInput: true,
        }),
      );
      await manager.insert(WorkflowTriggerEventEntity, {
        ...key,
        runId: run.id,
      });
      return {
        test: false as const,
        runId: run.id,
        queued: true,
        duplicate: false,
        responseNode: responder?.nodeKey,
      };
    });
  }
}
