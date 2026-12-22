"use client";

import { Button, Input } from "@workflow/ui";
import {
  ArrowUpRight,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ThemeToggle } from "../components/ThemeToggle";
import { apiMessage } from "../lib/api/query";
import { useApiQuery } from "../lib/api/useApi";
import { listWorkflows } from "./builder/actions";
import { workflowKeys } from "./builder/query-keys";

export default function Home() {
  const [search, setSearch] = useState("");
  const library = useApiQuery(workflowKeys.list, listWorkflows);
  const rows = library.data?.filter((entry) =>
    entry.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <main className="mx-auto max-w-5xl px-5 pb-16 sm:px-10">
      <header className="flex flex-wrap items-center gap-3 border-b py-5">
        <span className="mr-auto flex items-center gap-2 font-medium">
          <Workflow size={20} />
          Workflow Engine
        </span>
        <Button asChild variant="ghost" size="sm">
          <Link href="/credentials">
            <KeyRound />
            Credentials
          </Link>
        </Button>
        <ThemeToggle />
      </header>
      <section className="my-10 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-medium tracking-tight">
          Workflows
        </h1>
        <Button asChild variant="outline">
          <Link href="/builder">Resume local draft</Link>
        </Button>
        <Button asChild>
          <Link href="/builder?workflow=new">
            <Plus />
            New workflow
          </Link>
        </Button>
      </section>
      <div className="mb-4 flex items-center gap-2">
        <div className="relative mr-auto w-full max-w-sm">
          <Search
            size={16}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            className="pl-9"
            type="search"
            aria-label="Search workflows"
            placeholder="Search workflows"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Refresh workflows"
          disabled={library.isFetching}
          onClick={() => void library.refetch()}
        >
          <RefreshCw className={library.isFetching ? "animate-spin" : ""} />
        </Button>
      </div>
      {library.isError && (
        <p role="alert">
          {apiMessage(
            library.error,
            "Could not load workflows. Try refreshing.",
          )}
        </p>
      )}
      {library.isPending && <p role="status">Loading workflows…</p>}
      {rows && (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {rows.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center pr-3 hover:bg-muted"
            >
              <Link
                href={`/builder?workflow=${entry.id}`}
                className="flex min-w-0 flex-1 items-center gap-3 p-4 font-medium"
              >
                <Workflow
                  className="shrink-0 text-muted-foreground"
                  size={18}
                />
                <span className="truncate">{entry.name}</span>
              </Link>
              <Button variant="ghost" size="sm" asChild>
                <Link
                  href={`/versions?workflow=${entry.id}`}
                  aria-label={`Versions of ${entry.name}`}
                >
                  Versions
                </Link>
              </Button>
            </li>
          ))}
          {!rows.length && (
            <li className="p-10 text-center text-sm text-muted-foreground">
              {search.trim()
                ? "No matching workflows."
                : "No saved workflows yet."}
            </li>
          )}
        </ul>
      )}
      <footer className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-muted-foreground">
        <Link
          className="flex items-center gap-1 hover:underline"
          href="/builder?workflow=order-starter"
        >
          Try the order fulfillment template <ArrowUpRight size={15} />
        </Link>
        <Link href="/design-system" className="hover:underline">
          Design system
        </Link>
      </footer>
    </main>
  );
}
