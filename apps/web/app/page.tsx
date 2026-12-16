import { listWorkflows } from "./actions";
import { Builder } from "./library";

export const dynamic = "force-dynamic";

export default async function Home() {
  return <Builder workflows={await listWorkflows()} />;
}
