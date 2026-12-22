import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "../../components/ThemeToggle";
import { VersionHistory } from "./VersionHistory";

export const metadata = { title: "Version history" };
export default async function Versions({
  searchParams,
}: PageProps<"/versions">) {
  const { workflow } = await searchParams;
  return (
    <main className="mx-auto max-w-5xl px-5 py-6 sm:px-10">
      <header className="mb-8 flex items-center justify-between">
        <Link
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          href="/"
        >
          <ArrowLeft size={16} />
          Workflows
        </Link>
        <ThemeToggle />
      </header>
      {typeof workflow === "string" ? (
        <VersionHistory key={workflow} workflowId={workflow} />
      ) : (
        <p role="alert">Choose a workflow from the library.</p>
      )}
    </main>
  );
}
