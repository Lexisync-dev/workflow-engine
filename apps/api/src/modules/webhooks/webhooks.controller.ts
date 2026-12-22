import type { ServerResponse } from "node:http";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  SetMetadata,
} from "@nestjs/common";
import { WebhookActionSchema } from "@workflow/contracts";
import { Webhooks } from "@workflow/triggers";
import { WEBHOOK_INGRESS } from "../../common/guards/access.guard";
import { RunQueueService } from "../../infrastructure/queue/run-queue.service";

interface HookRequest {
  method: string;
  body: unknown;
  query: unknown;
  get(header: string): string | undefined;
}

@Controller()
export class WebhooksController {
  constructor(
    @Inject(Webhooks) private readonly webhooks: Webhooks,
    @Inject(RunQueueService) private readonly queue: RunQueueService,
  ) {}
  @Get("playground/workflows/:id/webhook")
  @Header("Cache-Control", "no-store")
  status(@Param("id", ParseUUIDPipe) id: string) {
    return this.webhooks.status(id);
  }

  @Post("playground/workflows/:id/webhook")
  @HttpCode(200)
  change(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const request = WebhookActionSchema.safeParse(body);
    if (!request.success)
      throw new BadRequestException("Invalid webhook action.");
    return this.webhooks.change(id, request.data);
  }

  @Get("webhooks/:scope/:id")
  @SetMetadata(WEBHOOK_INGRESS, true)
  @HttpCode(202)
  @Header("Cache-Control", "no-store")
  getEvent(
    @Param("scope") scope: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: HookRequest,
    @Res() res: ServerResponse,
  ) {
    return this.deliver(scope, id, req, res);
  }

  @Post("webhooks/:scope/:id")
  @SetMetadata(WEBHOOK_INGRESS, true)
  @HttpCode(202)
  @Header("Cache-Control", "no-store")
  postEvent(
    @Param("scope") scope: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: HookRequest,
    @Res() res: ServerResponse,
  ) {
    return this.deliver(scope, id, req, res);
  }

  private async deliver(
    scope: string,
    id: string,
    req: HookRequest,
    res: ServerResponse,
  ) {
    function send(status: number, value: unknown) {
      if (res.destroyed || res.writableEnded) return;
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(JSON.stringify(value));
    }
    const secret = req.get("x-webhook-secret") ?? "";
    const eventId = req.get("x-event-id") ?? "";
    const requestId = req.get("x-request-id") ?? "";
    const type = req.get("content-type") ?? "";
    const { query, body } = req;
    if (scope !== "test" && scope !== "live") throw new NotFoundException();
    if (!["GET", "POST"].includes(req.method))
      throw new HttpException("Use GET or POST.", 405);
    const event = await this.webhooks.receive(id, scope === "test", {
      method: req.method,
      secret,
      eventId,
      requestId,
      query,
      body,
      json: type.split(";")[0].trim().toLowerCase() === "application/json",
    });
    if (event.test) return send(202, { captured: true });
    if (event.queued) {
      try {
        await this.queue.dispatch(event.runId);
      } catch {
        throw new ServiceUnavailableException();
      }
    }
    if (event.responseNode && !res.destroyed) {
      const abort = new AbortController();
      const stop = () => abort.abort();
      res.once("close", stop);
      try {
        const reply = await this.webhooks.replies.wait(
          event.runId,
          event.responseNode,
          abort.signal,
        );
        if (reply) {
          for (const [name, value] of Object.entries(reply.headers))
            res.setHeader(name, value);
          return send(reply.status, reply.body);
        }
      } finally {
        res.off("close", stop);
      }
    }
    return send(202, { runId: event.runId, duplicate: event.duplicate });
  }
}
