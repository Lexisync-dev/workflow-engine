import { createCredentialResolver } from "@workflow/credentials";
import type { NodeExecutor } from "@workflow/engine";
import { executeHttpRequest, parseHttpTargets } from "@workflow/nodes";
import { Raw } from "typeorm";
import type { Runs } from "./lease";

export function httpTargets() {
  return parseHttpTargets(
    process.env.WORKFLOW_HTTP_TARGETS || "[]",
    process.env.WORKFLOW_ENV === "local",
  );
}
export function leasedHttpRequest(
  runs: Runs,
  workerToken: string,
): NodeExecutor {
  return (ctx) =>
    executeHttpRequest(ctx, {
      targets: httpTargets(),
      async authorize(target, send) {
        const { runId, nodeKey } = ctx;
        if (target.kind) {
          const resolve = createCredentialResolver(runs.manager.dataSource);
          return resolve(
            {
              runId,
              nodeKey,
              workerToken,
              nodeKind: "httpRequest",
              credentialId: target.credentialId,
              credentialKind: target.kind,
            },
            send,
          );
        }
        if (
          !(await runs.existsBy({
            id: runId,
            status: "running",
            workerToken,
            leaseUntil: Raw((column) => `${column}>clock_timestamp()`),
          }))
        )
          throw new Error("Inactive workflow run.");
        await send();
      },
    });
}
