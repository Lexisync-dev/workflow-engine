import Link from "next/link";
import { openWorkflow } from "./actions";
import WorkflowEditor from "./WorkflowEditor";
export async function SavedWorkflow({
  id,
  showHistory = false,
}: {
  id: string;
  showHistory?: boolean;
}) {
  const workflow = await openWorkflow(id);
  if ("error" in workflow)
    return (
      <main>
        <p role="alert">{workflow.error}</p>
        <Link href="/workflows">Back to workflows</Link>
      </main>
    );
  return (
    <WorkflowEditor key={id} initial={workflow} showHistory={showHistory} />
  );
}
