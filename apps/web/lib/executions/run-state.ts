import type { PlaygroundResult } from "@workflow/contracts";
export function isActiveStatus(status?: PlaygroundResult["status"]) {
  return status === "queued" || status === "running" || status === "waiting";
}
