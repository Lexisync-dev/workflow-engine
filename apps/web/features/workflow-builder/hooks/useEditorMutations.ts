import {
  cancelRun,
  debugWorkflow,
  executeWorkflow,
  publishWorkflow,
  retryDelivery,
  saveWorkflow,
  testWorkflow,
} from "../../../lib/api/actions";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiMutation } from "../../../lib/query/useApi";
export function useEditorMutations() {
  return {
    save: useApiMutation(saveWorkflow, [workflowKeys.list]),
    publish: useApiMutation(publishWorkflow, [workflowKeys.list]),
    execute: useApiMutation(executeWorkflow),
    pausedRun: useApiMutation(debugWorkflow),
    cancel: useApiMutation(cancelRun),
    preview: useApiMutation(testWorkflow),
    deliver: useApiMutation(retryDelivery),
  };
}
