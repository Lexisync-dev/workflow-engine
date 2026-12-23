"use client";
import { Button } from "@workflow/ui";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-3 p-5">
      <h1 className="text-xl font-medium">Could not display this page</h1>
      <p role="alert">
        Check the latest saved state before repeating an action.
      </p>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/">Workflows</Link>
        </Button>
      </div>
    </main>
  );
}
