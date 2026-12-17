import type { RunId } from "@workflow/types";
export interface DispatchResponse {
  runId: RunId;
  dispatched: boolean;
}
