import { listWorkflows } from "../features/workflow-library/actions";
import { Builder } from "../features/workflow-library/library";

export const dynamic = "force-dynamic";

export default async function Home() {
  return <Builder workflows={await listWorkflows()} />;
}
