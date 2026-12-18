import { Suspense } from "react";
import { library } from "../../features/workflow-editor/actions";
import { SavedWorkflows } from "../../features/workflow-library/components/SavedWorkflows";
export const dynamic = "force-dynamic";
export default function Workflows() {
  return (
    <Suspense fallback={<SavedWorkflows />}>
      <Library />
    </Suspense>
  );
}
async function Library() {
  return <SavedWorkflows entries={await library()} />;
}
