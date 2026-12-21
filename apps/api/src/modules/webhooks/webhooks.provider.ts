import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { createLogger } from "@workflow/logger";
import { Webhooks } from "@workflow/triggers";
import { DataSource } from "typeorm";

function baseUrl() {
  const configured = process.env.WORKFLOW_WEBHOOK_BASE_URL;
  const production =
    (process.env.WORKFLOW_ENV ?? process.env.NODE_ENV) === "production";
  if (!configured)
    return production
      ? ""
      : `http://127.0.0.1:${process.env.API_PORT || "3001"}`;
  try {
    const url = new URL(configured);
    if (
      (url.protocol === "https:" ||
        (!production && url.protocol === "http:")) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    )
      return (url.origin + url.pathname).replace(/\/$/, "");
  } catch {}
  throw new Error("Invalid WORKFLOW_WEBHOOK_BASE_URL");
}
@Injectable()
export class WebhookProvider extends Webhooks implements OnModuleDestroy {
  private readonly timer: ReturnType<typeof setInterval>;
  constructor(@Inject(DataSource) db: DataSource) {
    super(db, baseUrl());
    this.timer = setInterval(
      () =>
        void this.clearExpired().catch(() =>
          createLogger("webhooks").error("cleanup.failed"),
        ),
      60000,
    );
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
}
