import type { WorkflowId } from "../common/identifiers";
export interface WorkflowIdentity {
  id: WorkflowId;
  name: string;
}

export interface WorkflowOrganization {
  revision: number;
  folder: string;
  tags: string[];
  favorite: boolean;
}
