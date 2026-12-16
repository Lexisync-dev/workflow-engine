export interface HealthResponse {
  status: "ok";
}

export interface WorkflowInput {
  name: string;
  description?: string;
  steps?: string[];
}

export interface Workflow extends Required<WorkflowInput> {
  id: string;
  createdAt: string;
  updatedAt: string;
}
