import { SavedWorkflow } from "../../../../features/workflow-editor/SavedWorkflow";
export default async function Page({
  params,
}: {
  params: Promise<{ workflowId: string }>;
}) {
  const { workflowId } = await params;
  return <SavedWorkflow id={workflowId} showHistory />;
}
