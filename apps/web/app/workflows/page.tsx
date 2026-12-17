import { library } from "../../features/workflow-editor/actions";
import { SavedWorkflows } from "../../features/workflow-library/components/SavedWorkflows";
export const dynamic = "force-dynamic";
export default async function Workflows() {
  return <SavedWorkflows entries={await library()} />;
}
