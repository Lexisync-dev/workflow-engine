"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { WorkspaceRun } from "@workflow/contracts";
import { Button, toast } from "@workflow/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "../../components/WorkspaceShell";
import { unwrap } from "../../lib/api/query";
import { useApiQuery } from "../../lib/api/useApi";
import { displayTime, usePreferences } from "../../lib/preferences";
import { listCredentials } from "../credentials/actions";
import { ExecutionDetails } from "../executions/ExecutionDetails";
import { dependencies, workspaceRuns } from "../workflow-builder/actions";
import { notices, readIds } from "./notices";

const key = "workflow:read-notices:v1";
export default function Notifications() {
  const [read, mark] = useState<string[]>([]);
  const [only, filter] = useState(false);
  const [selected, select] = useState<WorkspaceRun>();
  const zone = usePreferences((s) => s.zone);
  useEffect(() => {
    function load() {
      try {
        mark(readIds(localStorage.getItem(key)));
      } catch {
        mark([]);
      }
    }
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  function store(ids: string[]) {
    const next = [...new Set(ids)].slice(-1000);
    mark(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast.error("Read status will reset on reload.");
    }
  }
  const feed = useInfiniteQuery({
    queryKey: ["workspace-runs", "notifications"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(workspaceRuns({ before: pageParam })),
    getNextPageParam: (p) => p.next,
    refetchInterval: 30000,
    gcTime: 0,
  });
  const credentials = useApiQuery(["credentials"], listCredentials, {
    refetchOnMount: "always",
  });
  const refs = useApiQuery(["dependencies"], dependencies, {
    refetchOnMount: "always",
  });
  const items = notices(
    feed.data?.pages.flatMap((p) => p.runs) ?? [],
    credentials.data?.credentials ?? [],
    refs.data ?? [],
    Date.now(),
  );
  const seen = new Set(read);
  const unread = items.filter((n) => !seen.has(n.id));
  const visible = only ? unread : items;
  const loading = feed.isPending || refs.isPending || credentials.isPending;
  return (
    <WorkspaceShell page="Notifications">
      <header className="flex flex-wrap items-center gap-3 border-b pb-5">
        <h1 className="mr-auto text-3xl font-medium">Notifications</h1>
        <label className="text-sm">
          <input
            type="checkbox"
            checked={only}
            onChange={() => filter(!only)}
          />{" "}
          Unread ({unread.length})
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={!unread.length}
          onClick={() => store([...read, ...unread.map((n) => n.id)])}
        >
          Mark loaded as read
        </Button>
      </header>
      <p className="py-3 text-xs text-muted-foreground">
        Run history and current reminders · read status saved in this browser
      </p>
      {[feed, credentials, refs].some((q) => q.error) && (
        <p role="alert">
          Some notifications could not load.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              void feed.refetch();
              void credentials.refetch();
              void refs.refetch();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {!visible.length && (
        <p role="status">
          {loading
            ? "Loading…"
            : "No matching notifications in the loaded history."}
        </p>
      )}
      {visible.map((n) => {
        const done = seen.has(n.id);
        const visit = () => {
          store([...read, n.id]);
          if (n.run) select(n.run);
        };
        const content = (
          <>
            <span className={done ? "font-normal" : "font-semibold"}>
              {n.title}
            </span>
            <span
              className={
                n.attention
                  ? "block text-destructive"
                  : "block text-muted-foreground"
              }
            >
              {n.detail}
            </span>
            {n.run && (
              <small>
                {displayTime(n.run.finishedAt ?? n.run.queuedAt, zone)} · v
                {n.run.versionNo}
              </small>
            )}
          </>
        );
        return (
          <article
            className="flex items-center gap-3 border-b py-4 text-sm"
            key={n.id}
          >
            <span
              aria-hidden
              className={`size-2 rounded-full ${done ? "bg-transparent" : "bg-primary"}`}
            />
            {n.href ? (
              <Link className="flex-1" href={n.href} onClick={visit}>
                {content}
              </Link>
            ) : (
              <button
                type="button"
                className="flex-1 text-left"
                onClick={visit}
              >
                {content}
              </button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                store(done ? read.filter((id) => id !== n.id) : [...read, n.id])
              }
            >
              {done ? "Mark unread" : "Mark read"}
            </Button>
          </article>
        );
      })}
      {feed.hasNextPage && (
        <Button
          className="mt-4"
          variant="outline"
          disabled={feed.isFetching}
          onClick={() => void feed.fetchNextPage()}
        >
          Older runs
        </Button>
      )}
      {selected && (
        <ExecutionDetails run={selected} close={() => select(undefined)} />
      )}
    </WorkspaceShell>
  );
}
