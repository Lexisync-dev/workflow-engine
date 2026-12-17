import type { RunId } from "@workflow/types";
export interface CancelWorkflowResponse {
  runId: RunId;
  status: "cancelled";
}
