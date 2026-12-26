"use client";

import {
  Button,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@workflow/ui";
import {
  Activity,
  Bell,
  BookOpen,
  ChartColumn,
  ChevronRight,
  KeyRound,
  Layers3,
  LayoutDashboard,
  Menu,
  Network,
  PanelLeft,
  Settings,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { Commands } from "./Commands";
import { ThemeToggle } from "./ThemeToggle";

const navigation = [
  { href: "/", label: "Workflows", icon: Workflow },
  { href: "/templates", label: "Templates", icon: BookOpen },
  { href: "/executions", label: "Executions", icon: Activity },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
  { href: "/dependencies", label: "Dependencies", icon: Network },
  { href: "/credentials", label: "Credentials", icon: KeyRound },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];
function Navigation({
  page,
  collapsed = false,
}: {
  page: string;
  collapsed?: boolean;
}) {
  return (
    <nav
      aria-label="Workspace"
      className="flex h-full flex-col gap-1 overflow-y-auto p-3"
    >
      <Link
        href="/"
        className="mb-6 flex h-10 items-center gap-3 whitespace-nowrap px-2 font-medium"
        aria-label="Workflow Engine"
      >
        <Layers3 size={21} />
        {!collapsed && "Workflow Engine"}
      </Link>
      {navigation.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          title={label}
          aria-label={label}
          aria-current={page === label ? "page" : undefined}
          className="flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm text-muted-foreground hover:bg-muted aria-[current=page]:bg-secondary aria-[current=page]:font-medium aria-[current=page]:text-secondary-foreground"
        >
          <Icon size={18} />
          {!collapsed && label}
        </Link>
      ))}
      <Link
        href="/design-system"
        title="Design system"
        aria-label="Design system"
        className="mt-auto flex items-center gap-3 rounded-lg p-2.5 text-sm text-muted-foreground hover:bg-muted"
      >
        <LayoutDashboard size={18} />
        {!collapsed && "Design system"}
      </Link>
    </nav>
  );
}
export function WorkspaceShell({
  page,
  children,
}: {
  page: string;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="flex min-h-dvh">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 border-r bg-card md:block ${collapsed ? "w-16" : "w-56"}`}
      >
        <Navigation page={page} collapsed={collapsed} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-15 items-center gap-3 border-b px-4 text-sm sm:px-7">
          <Button
            size="icon-sm"
            variant="ghost"
            className="hidden md:inline-flex"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeft />
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="md:hidden"
                aria-label="Open navigation"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64">
              <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
              <Navigation page={page} />
            </SheetContent>
          </Sheet>
          <Link href="/" className="text-muted-foreground hover:underline">
            Workspace
          </Link>
          <ChevronRight size={14} className="text-muted-foreground" />
          {page === "Version history" && (
            <>
              <Link href="/">Workflows</Link>
              <ChevronRight size={14} />
            </>
          )}
          <span className="mr-auto truncate">{page}</span>
          <Commands />
          <ThemeToggle />
        </header>
        <main
          id="workspace-main"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 py-7 sm:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
