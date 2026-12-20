import { Button } from "@workflow/ui";
import Link from "next/link";
import { ComponentPreview } from "../components/ComponentPreview";
import { ThemeToggle } from "../components/ThemeToggle";
import { WorkflowIllustration } from "../components/WorkflowIllustration";

export default function Home() {
  return (
    <main className="relative grid min-h-dvh place-items-center px-6 py-20 text-center">
      <div className="absolute top-5 right-5">
        <ThemeToggle />
      </div>
      <div className="flex w-full max-w-xl flex-col items-center">
        <WorkflowIllustration />
        <h1 className="mt-6 text-4xl font-medium tracking-tight sm:text-6xl">
          Workflow Engine
        </h1>
        <p className="mt-4 mb-8 text-base text-muted-foreground sm:text-lg">
          Next.js starter with{" "}
          <code className="rounded-md bg-muted px-2 py-1 text-sm text-foreground">
            @workflow/ui
          </code>
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href="/builder">Open builder</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/credentials">Credentials</Link>
          </Button>
          <ComponentPreview />
          <Button asChild variant="outline" size="lg">
            <Link href="/design-system">Design system</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
