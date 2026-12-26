import "@xyflow/react/dist/style.css";
import { Button } from "@workflow/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { loadWorkflow } from "../../features/workflow-builder/actions";
import { Builder } from "../../features/workflow-builder/Builder";

export const metadata: Metadata = { title: "Workflow builder" };
export default async function BuilderPage({
  searchParams,
}: PageProps<"/builder">) {
  const { workflow } = await searchParams;
  if (!workflow) return <Builder />;
  if (workflow === "new" || workflow === "order-starter")
    return <Builder starter={workflow} />;
  const saved = await loadWorkflow(String(workflow)).catch(() => ({
    error: "Could not open this workflow.",
  }));
  if ("error" in saved)
    return (
      <main className="grid min-h-dvh place-content-center gap-5 text-center">
        <p role="alert">{saved.error}</p>
        <Button asChild>
          <Link href="/builder">Back to builder</Link>
        </Button>
      </main>
    );
  return <Builder saved={saved} />;
}
