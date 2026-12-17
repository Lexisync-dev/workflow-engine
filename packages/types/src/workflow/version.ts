import type { VersionId } from "../common/identifiers";
import type { WorkflowIdentity } from "./workflow";
export interface WorkflowVersion extends WorkflowIdentity {
  revision: number;
  versionId: VersionId;
  versionNo: number;
  published: boolean;
}
