"use client";
import type { ApiError, PlaygroundEntry } from "@workflow/contracts";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Input,
} from "@workflow/ui";
import {
  ChevronDown,
  FilePenLine,
  History,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  Workflow,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { WorkspaceShell } from "../../../components/WorkspaceShell";
import { localEntries } from "../../workflow-editor/utils/drafts";
import { filterEntries, type Sort, sorts } from "../library";
import { QuickStart } from "./QuickStart";
import s from "./saved.module.css";

const sections = {
  all: "Workflows",
  starred: "Starred",
  local: "Local drafts",
};
const starKey = "workflow-stars-v1";
type Entry = PlaygroundEntry & { href?: string };
export function SavedWorkflows({
  entries,
}: {
  entries?: PlaygroundEntry[] | ApiError;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [pending, retry] = useTransition();
  const search = useRef<HTMLInputElement>(null);
  const [stars, setStars] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Entry[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [grid, setGrid] = useState(false);
  const section = params.get("view");
  const view = section === "starred" || section === "local" ? section : "all";
  const query = params.get("q") ?? "";
  const order = params.get("sort");
  const sort: Sort =
    order === "ascending" || order === "descending" ? order : "recent";
  const local = view === "local";
  function change(key: string, value: string) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
  }
  useEffect(() => {
    function load() {
      try {
        setDrafts(localEntries(localStorage));
        const stored = JSON.parse(localStorage.getItem(starKey) ?? "[]");
        if (Array.isArray(stored))
          setStars(stored.filter((id) => typeof id === "string"));
      } catch {
        setStorageError(true);
      }
    }
    function shortcut(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        document.activeElement === document.body
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    }
    load();
    window.addEventListener("storage", load);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  function toggle(id: string) {
    const next = stars.includes(id)
      ? stars.filter((item) => item !== id)
      : [...stars, id];
    setStars(next);
    try {
      localStorage.setItem(starKey, JSON.stringify(next));
    } catch {
      setStorageError(true);
    }
  }
  const saved = Array.isArray(entries) ? entries : [];
  const source = local
    ? drafts
    : view === "starred"
      ? saved.filter((item) => stars.includes(item.id))
      : saved;
  const rows = filterEntries<Entry>(source, query, sort);
  const failed = !local && entries && "error" in entries;
  const loading = !local && (!entries || pending);
  const title = sections[view];
  return (
    <WorkspaceShell
      search={
        <div className={s.search}>
          <Search size={23} />
          <Input
            ref={search}
            aria-label="Search workflows"
            placeholder="Search workflows"
            value={query}
            onChange={(e) => change("q", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") change("q", "");
            }}
          />
          {query ? (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Clear search"
              onClick={() => {
                change("q", "");
                search.current?.focus();
              }}
            >
              <X />
            </Button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
      }
      navigation={Object.entries(sections).map(([key, label]) => {
        const Icon =
          key === "local" ? FilePenLine : key === "starred" ? Star : Workflow;
        return (
          <Link
            key={key}
            href={key === "all" ? "/workflows" : `/workflows?view=${key}`}
            aria-current={view === key ? "page" : undefined}
          >
            <Icon size={21} />
            {label}
            {key === "local" && drafts.length > 0 && (
              <span>{drafts.length}</span>
            )}
          </Link>
        );
      })}
    >
      <div className={s.heading}>
        <h1>{title}</h1>
        <Button asChild>
          <Link href="/workflows/new" prefetch={false}>
            <Plus className="size-5" />
            New workflow
          </Link>
        </Button>
      </div>
      {view === "all" && !query && <QuickStart />}
      {storageError && (
        <p role="alert">
          Browser storage unavailable. Drafts or stars may be missing.
        </p>
      )}
      <div className={s.tools}>
        <h2>
          {query
            ? "Search results"
            : local
              ? "On this device"
              : view === "starred"
                ? "Starred workflows"
                : "Saved workflows"}
          {!failed && !loading && <span aria-live="polite">{rows.length}</span>}
        </h2>
        {!local && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="px-3"
                aria-label={`Sort workflows: ${sorts[sort]}`}
              >
                {sorts[sort]}
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup
                value={sort}
                onValueChange={(value) =>
                  change("sort", value === "recent" ? "" : value)
                }
              >
                {Object.entries(sorts).map(([key, name]) => (
                  <DropdownMenuRadioItem key={key} value={key}>
                    {name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <div className={s.views}>
          <Button
            variant="ghost"
            size="icon"
            aria-label="List view"
            aria-pressed={!grid}
            onClick={() => setGrid(false)}
          >
            <List className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Grid view"
            aria-pressed={grid}
            onClick={() => setGrid(true)}
          >
            <LayoutGrid className="size-5" />
          </Button>
        </div>
      </div>
      {loading ? (
        <p className={s.empty} aria-busy="true">
          Loading workflows…
        </p>
      ) : failed ? (
        <div className={s.empty}>
          <p role="alert">{entries.error}</p>
          <Button
            variant="secondary"
            onClick={() => retry(() => router.refresh())}
          >
            Try again
          </Button>
        </div>
      ) : !rows.length ? (
        <div className={s.empty}>
          <Workflow size={36} />
          <h2>
            {query
              ? "No matching workflows"
              : local
                ? "No local drafts"
                : view === "starred"
                  ? "No starred workflows"
                  : "No saved workflows yet"}
          </h2>
          {query ? (
            <Button variant="secondary" onClick={() => change("q", "")}>
              Clear search
            </Button>
          ) : (
            <p>
              {local
                ? "Unsaved edits in this browser appear here."
                : view === "starred"
                  ? "Select the star beside a workflow to find it here."
                  : "Create a workflow or try a quick start, then save it here."}
            </p>
          )}
        </div>
      ) : (
        <ul className={s.rows} data-grid={grid}>
          {rows.map(({ id, name, href }, index) => {
            const starred = stars.includes(id);
            const url = `/workflows/${encodeURIComponent(id)}`;
            return (
              <li key={id}>
                <Link className={s.name} href={href ?? url} prefetch={false}>
                  <span data-tone={index % 5}>
                    {local ? <FilePenLine size={21} /> : <Workflow size={22} />}
                  </span>
                  <b>{name}</b>
                </Link>
                {!local && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Star ${name}`}
                      aria-pressed={starred}
                      onClick={() => toggle(id)}
                    >
                      <Star
                        className="size-5"
                        fill={starred ? "#fbbc04" : "none"}
                        color={starred ? "#926000" : "currentColor"}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      asChild
                      className="text-primary px-3"
                    >
                      <Link
                        aria-label={`Execution history for ${name}`}
                        href={`${url}/executions`}
                        prefetch={false}
                      >
                        <History className="size-5" />
                        <span>Executions</span>
                      </Link>
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </WorkspaceShell>
  );
}
