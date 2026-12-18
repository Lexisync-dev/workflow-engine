import type { IncomingMessage, ServerResponse } from "node:http";
import type { LogFields } from "@workflow/logger";
import { observe } from "@workflow/observability";

export function traceRequest(
  req: IncomingMessage & { route?: { path?: string } },
  res: ServerResponse,
  next: () => void,
) {
  const method = req.method ?? "UNKNOWN";
  const fields: LogFields = { method };
  void observe(
    "http.request",
    fields,
    (span) =>
      new Promise<number>((resolve, reject) => {
        const { traceId } = span.spanContext();
        if (!/^0+$/.test(traceId)) res.setHeader("X-Trace-Id", traceId);
        function finish() {
          res.off("finish", finish);
          res.off("close", finish);
          const route =
            typeof req.route?.path === "string" ? req.route.path : "unmatched";
          const status = res.writableFinished ? res.statusCode : 499;
          fields.route = route;
          fields.statusCode = status;
          span.updateName(`${method} ${route}`);
          span.setAttributes({
            "http.request.method": method,
            "http.route": route,
            "http.response.status_code": status,
          });
          resolve(status);
        }
        res.once("finish", finish);
        res.once("close", finish);
        try {
          next();
        } catch (error) {
          reject(error);
        }
      }),
    {
      outcome: (code) =>
        code >= 500 ? "failed" : code >= 400 ? "rejected" : "succeeded",
      parent:
        typeof req.headers.traceparent === "string"
          ? req.headers.traceparent
          : undefined,
    },
  ).catch(next);
}
