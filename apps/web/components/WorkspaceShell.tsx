"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workflow/ui";
import { CircleHelp, Menu } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import s from "./workspace.module.css";

export function WorkspaceShell({
  children,
  search,
  navigation,
}: {
  children: ReactNode;
  search: ReactNode;
  navigation: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  return (
    <div className={s.shell} data-expanded={expanded}>
      <header className={s.top}>
        <div className={s.brand}>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle navigation"
            aria-controls="workspace-nav"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <Menu className="size-6" />
          </Button>
          <Link href="/workflows">
            <svg
              aria-hidden="true"
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
            >
              <path
                d="M8 18H13Q18 18 18 13V12Q18 7 23 7H26M13 18Q18 18 18 23V24Q18 29 23 29H26"
                stroke="#0b57d0"
                strokeWidth="4"
              />
              <rect x="1" y="11" width="14" height="14" rx="5" fill="#0b57d0" />
              <circle cx="28" cy="7" r="7" fill="#4285f4" />
              <rect
                x="21"
                y="22"
                width="14"
                height="14"
                rx="5"
                fill="#00a68b"
              />
            </svg>
            Workflow
          </Link>
        </div>
        <div className={s.search}>{search}</div>
        <div className={s.actions}>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Workflow help">
                <CircleHelp className="size-6" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Getting started</DialogTitle>
                <DialogDescription>
                  Start with a template or choose New workflow and add a manual
                  trigger. Connect nodes, test the graph, then save. Publish the
                  saved version to run it with a worker.
                </DialogDescription>
              </DialogHeader>
              <p>
                Use Executions to review previous runs. Local drafts and stars
                stay in this browser.
              </p>
            </DialogContent>
          </Dialog>
          <span className={s.avatar} title="Workflow workspace">
            W
          </span>
        </div>
      </header>
      <nav
        aria-label="Workspace"
        id="workspace-nav"
        className={s.rail}
        hidden={!expanded}
      >
        {navigation}
      </nav>
      <main className={s.panel}>{children}</main>
    </div>
  );
}
