import {
  Injectable,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { executionConfig, workerConcurrency } from "@workflow/config";
import { WorkflowRunEntity } from "@workflow/database";
import { createLogger } from "@workflow/logger";
import { detached } from "@workflow/observability";
import { executeLeased, executors, type Runs } from "@workflow/orchestrator";

// PostgreSQL is the pending list. Notifications only reduce polling latency.
@Injectable()
export class InProcessRunnerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  readonly enabled = executionConfig().mode === "in-process";
  private readonly limit = this.enabled ? workerConcurrency() : 0;
  private readonly active = new Map<string, Promise<void>>();
  private timer?: ReturnType<typeof setInterval>;
  private scan?: Promise<void>;
  private pending = false;
  private stopped = false;

  constructor(
    @InjectRepository(WorkflowRunEntity) private readonly runs: Runs,
  ) {}
  onApplicationBootstrap() {
    if (!this.enabled) return;
    this.timer = setInterval(() => this.wake(), 5000);
    this.wake();
  }
  wake() {
    if (this.stopped || !this.enabled) return;
    this.pending = true;
    this.scan ??= detached(() => this.pump())
      .catch(() => createLogger("local").error("local.scan_failed"))
      .finally(() => {
        this.scan = undefined;
        if (this.pending) this.wake();
      });
  }
  private async pump() {
    await new Promise<void>((resolve) => setImmediate(resolve));
    this.pending = false;
    const available = this.limit - this.active.size;
    if (this.stopped || !available) return;
    const rows: { id: string }[] = await this.runs.query(
      `
    SELECT r.id FROM workflow_runs r
    JOIN workflow_versions v ON r.version_id=v.id
    JOIN workflows w ON v.workflow_id=w.id
    WHERE w.is_playground AND NOT (r.id=ANY($1::uuid[]))
     AND (r.status='queued' OR (r.status='waiting' AND r.resume_at<=statement_timestamp()) OR (r.status='running' AND r.lease_until<=statement_timestamp()))
    ORDER BY r.queued_at,r.id LIMIT $2`,
      [[...this.active.keys()], available],
    );
    if (this.stopped) return;
    for (const { id } of rows) {
      const task = executeLeased(this.runs, id, executors).then(
        () => {
          this.active.delete(id);
          this.wake();
        },
        () => {
          this.active.delete(id);
          // Wait for the periodic scan on database failure or a lost claim.
          createLogger("local").warn("local.claim_interrupted", { runId: id });
        },
      );
      this.active.set(id, task);
    }
  }
  async onModuleDestroy() {
    this.stopped = true;
    clearInterval(this.timer);
    await this.scan;
    await Promise.all(this.active.values());
  }
}
