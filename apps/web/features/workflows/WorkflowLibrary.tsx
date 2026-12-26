"use client";

import { definitions } from "@workflow/node-definitions";
import { Button, Input, NativeSelect, NativeSelectOption } from "@workflow/ui";
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "../../components/WorkspaceShell";
import { apiMessage } from "../../lib/api/query";
import { useApiQuery } from "../../lib/api/useApi";
import { listWorkflows } from "../workflow-builder/actions";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { workflowKeys } from "../workflow-builder/query-keys";
import { Activation } from "./Activation";
import { ImportWorkflow } from "./ImportWorkflow";
import { libraryRows, personalRows } from "./library";
import { Organize, useOrganization } from "./Organization";
import { WorkflowActions } from "./WorkflowActions";

export default function Home() {
  const [search, setSearch] = useState("");
  const library = useApiQuery(workflowKeys.list, listWorkflows);
  const [grid, setGrid] = useState(false);
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("recent");
  const [group, setGroup] = useState("all");
  const { items: local, patch, load } = useOrganization();
  useEffect(load, [load]);
  const items = Object.fromEntries(
    (library.data ?? []).map((w) => [
      w.id,
      { ...local[w.id], ...w.organization },
    ]),
  );
  const prefs = (library.data ?? []).map((w) => items[w.id]);
  const folders = new Set(prefs.flatMap((p) => (p?.folder ? [p.folder] : [])));
  const labels = new Set(prefs.flatMap((p) => p?.tags ?? []));
  const rows =
    library.data &&
    personalRows(libraryRows(library.data, search, status, sort), items, group);
  return (
    <WorkspaceShell page="Workflows">
      <section className="mb-7 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-medium tracking-tight">
          Workflows
        </h1>
        <ImportWorkflow />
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
      <div className="mb-4 flex flex-wrap items-center gap-2">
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
        <NativeSelect
          aria-label="Collection"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <NativeSelectOption value="all">All workflows</NativeSelectOption>
          <NativeSelectOption value="favorites">Favorites</NativeSelectOption>
          <NativeSelectOption value="recent">
            Recently opened
          </NativeSelectOption>
          {[...folders].sort().map((f) => (
            <NativeSelectOption key={f} value={`folder:${f}`}>
              Folder / {f}
            </NativeSelectOption>
          ))}
          {[...labels].sort().map((t) => (
            <NativeSelectOption key={t} value={`tag:${t}`}>
              Tag / {t}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Workflow status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {["all", "draft", "published", "active"].map((k) => (
            <NativeSelectOption key={k} value={k}>
              {k === "all" ? "All states" : k[0].toUpperCase() + k.slice(1)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          disabled={group === "recent"}
          aria-label="Sort workflows"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <NativeSelectOption value="recent">Last updated</NativeSelectOption>
          <NativeSelectOption value="oldest">Oldest first</NativeSelectOption>
          <NativeSelectOption value="name">Name A–Z</NativeSelectOption>
        </NativeSelect>
        <Button
          variant="ghost"
          size="icon"
          aria-label={grid ? "List view" : "Grid view"}
          onClick={() => setGrid(!grid)}
        >
          {grid ? <List /> : <LayoutGrid />}
        </Button>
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
        <ul
          className={
            grid
              ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
              : "divide-y rounded-xl border bg-card"
          }
        >
          {rows.map((entry) => (
            <li
              key={entry.id}
              className={
                grid
                  ? "min-w-0 rounded-xl border bg-card p-2 hover:border-foreground/40"
                  : "flex flex-wrap items-center pr-2 hover:bg-muted"
              }
            >
              <Link
                onClick={() => patch(entry.id, { opened: Date.now() })}
                href={`/builder?workflow=${entry.id}`}
                className="flex min-w-44 flex-1 items-center gap-3 p-4 font-medium"
              >
                <span className="w-8 shrink-0">
                  {entry.trigger ? (
                    <Glyph kind={entry.trigger} />
                  ) : (
                    <Workflow size={20} />
                  )}
                </span>
                <span
                  className={
                    grid
                      ? "min-w-0"
                      : "grid min-w-0 flex-1 items-center gap-1 lg:grid-cols-[minmax(0,1fr)_120px_114px] lg:gap-4"
                  }
                >
                  <span className="block min-w-0">
                    <span className="block truncate text-sm">{entry.name}</span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {[
                        items[entry.id]?.folder,
                        ...(items[entry.id]?.tags ?? []),
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {entry.trigger
                        ? definitions[entry.trigger].name
                        : "No trigger"}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-x-2 text-xs font-normal lg:flex-col">
                    <span>
                      {entry.published ? "Published" : "Draft"} v
                      {entry.versionNo}
                    </span>
                    {entry.activeVersionNo != null && (
                      <span className="font-medium text-emerald-700 dark:text-emerald-300">
                        Active v{entry.activeVersionNo}
                      </span>
                    )}
                  </span>
                  <time
                    className="text-xs font-normal text-muted-foreground"
                    dateTime={entry.updatedAt}
                    title={new Date(entry.updatedAt).toLocaleString()}
                  >
                    {new Date(entry.updatedAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </time>
                </span>
              </Link>
              <Button variant="ghost" size="sm" asChild>
                <Link
                  href={`/versions?workflow=${entry.id}`}
                  aria-label={`Versions of ${entry.name}`}
                >
                  Versions
                </Link>
              </Button>
              <Activation entry={entry} />
              <Organize entry={entry} />
              <WorkflowActions entry={entry} />
            </li>
          ))}
          {!rows.length && (
            <li className="p-10 text-center text-sm text-muted-foreground">
              {library.data?.length
                ? "No matches. Clear your search or choose All workflows."
                : "Create a workflow or try the order fulfillment template below."}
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
      </footer>
    </WorkspaceShell>
  );
}
