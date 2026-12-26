"use client";
import { Button, Input, Kbd, TooltipProvider, toast } from "@workflow/ui";
import {
  AppWindow,
  Blocks,
  ChevronRight,
  Copy,
  LayoutGrid,
  ListFilter,
  MousePointer2,
  PanelTop,
  Search,
  Shapes,
  TextCursorInput,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "../../components/layout/ThemeToggle";
import { type Category, examples, filterExamples } from "./examples";
import s from "./gallery.module.css";

const categories = {
  All: LayoutGrid,
  Actions: MousePointer2,
  Forms: TextCursorInput,
  Navigation: PanelTop,
  Overlays: AppWindow,
  Layout: Blocks,
  Feedback: Shapes,
};

async function copyImport(name: string) {
  try {
    await navigator.clipboard.writeText(
      `import { ${name} } from "@workflow/ui";`,
    );
    toast.success(`Copied ${name} import`);
  } catch {
    toast.error("Clipboard access is unavailable.");
  }
}

export function Gallery() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("All");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focus(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        event.target === document.body
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  const visible = filterExamples(category, query);
  return (
    <TooltipProvider>
      <header className={s.top}>
        <div className={s.bar}>
          <Link href="/" className={s.home}>
            <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
              <path
                d="M10 20H14Q20 20 20 14T26 8H32M14 20Q20 20 20 26T26 32H32"
                fill="none"
                stroke="var(--input)"
                strokeWidth="5"
              />
              <rect
                x="1"
                y="12"
                width="16"
                height="16"
                rx="5"
                fill="var(--primary)"
              />
              <circle cx="32" cy="8" r="8" fill="var(--input)" />
              <circle cx="32" cy="32" r="8" fill="var(--primary)" />
            </svg>
            Workflow Engine
          </Link>
          <span className={s.crumb}>
            <ChevronRight size={16} />
            Design system
          </span>
          <div className={s.search}>
            <Search size={19} />
            <Input
              ref={search}
              aria-label="Search components"
              placeholder="Search components"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
            />
            {query ? (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                <X />
              </Button>
            ) : (
              <Kbd>/</Kbd>
            )}
          </div>
          <ThemeToggle />
        </div>
      </header>
      <main className={s.main}>
        <section className={s.banner}>
          <div>
            <h1>Design system</h1>
            <p>
              Explore {examples.length} interactive components from{" "}
              <code>@workflow/ui</code>
            </p>
          </div>
          <svg viewBox="0 0 440 194" aria-hidden="true" className={s.art}>
            <defs>
              <pattern
                id="grid"
                width="17"
                height="17"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="5" cy="5" r="1.7" fill="var(--border)" />
              </pattern>
            </defs>
            <circle cx="225" cy="96" r="195" fill="url(#grid)" opacity=".64" />
            <g transform="rotate(-12 106 95)">
              <rect
                x="38"
                y="24"
                width="132"
                height="132"
                rx="38"
                fill="var(--border)"
              />
              <rect
                x="58"
                y="46"
                width="92"
                height="48"
                rx="24"
                fill="var(--primary)"
              />
              <circle
                cx="126"
                cy="70"
                r="17"
                fill="var(--primary-foreground)"
              />
              <path
                d="M66 122H141"
                stroke="var(--primary-foreground)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <circle cx="92" cy="122" r="12" fill="var(--primary)" />
            </g>
            <path
              d="M197 39Q198 66 224 67Q198 68 197 95Q196 68 170 67Q196 66 197 39"
              fill="var(--input)"
            />
            <g transform="rotate(11 302 80)">
              <rect
                x="250"
                y="14"
                width="128"
                height="108"
                rx="24"
                fill="var(--primary-foreground)"
              />
              <circle cx="282" cy="46" r="15" fill="var(--primary)" />
              <path
                d="m275 46 5 5 9-10"
                stroke="var(--primary-foreground)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M313 46H356M272 78H355M272 96H326"
                stroke="var(--border)"
                strokeWidth="8"
                strokeLinecap="round"
              />
            </g>
            <g transform="rotate(-9 230 135)">
              <rect
                x="162"
                y="108"
                width="147"
                height="57"
                rx="29"
                fill="var(--primary)"
              />
              <path
                d="M188 136H239M263 136H285M274 125V147"
                stroke="var(--primary-foreground)"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </g>
            <path
              d="M247 138L290 162L271 166L263 184Z"
              fill="var(--primary)"
              stroke="var(--primary-foreground)"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="373" cy="135" r="33" fill="var(--border)" />
            <circle cx="373" cy="135" r="12" fill="var(--primary-foreground)" />
          </svg>
        </section>
        <nav className={s.filters} aria-label="Component categories">
          {(Object.keys(categories) as Category[]).map((key) => {
            const Icon = categories[key];
            return (
              <Button
                key={key}
                variant={category === key ? "default" : "outline"}
                aria-pressed={category === key}
                onClick={() => setCategory(key)}
              >
                <Icon />
                {key === "All" ? "All components" : key}
              </Button>
            );
          })}
        </nav>
        <div className={s.grid}>
          {visible.map(({ name, label, example, group }) => (
            <article key={name} className={s.tile} aria-label={label} id={name}>
              <div className={s.stage}>{example}</div>
              <div className={s.caption}>
                <div>
                  <h2>{label}</h2>
                  <p>{group}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  title={`Copy ${name} import`}
                  aria-label={`Copy ${name} import`}
                  onClick={() => copyImport(name)}
                >
                  <Copy className="size-[17px]" />
                </Button>
              </div>
            </article>
          ))}
        </div>
        {!visible.length && (
          <div className="flex flex-col items-center gap-4 py-16">
            <ListFilter />
            <p role="status">No matching components</p>
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setCategory("All");
              }}
            >
              Reset filters
            </Button>
          </div>
        )}
      </main>
    </TooltipProvider>
  );
}
