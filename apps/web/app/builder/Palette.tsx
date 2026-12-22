import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { Button, Input } from "@workflow/ui";
import { ChevronRight, Clock3, Plus, Search, Star, X } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";
import { Glyph } from "./NodeGlyph";
import { descriptions } from "./node-descriptions";
import s from "./palette.module.css";
import { usePalettePreferences } from "./palette-preferences";
import { type PaletteDrag, usePaletteDrag } from "./usePaletteDrag";

const categories = {
  triggers: "Triggers",
  integrations: "Integrations",
  transformations: "Transformations",
  "flow-control": "Flow control",
  outputs: "Outputs",
};
const catalog = Object.entries(categories).map(([key, title]) => ({
  title,
  kinds: Object.values(definitions)
    .filter((node) => node.category === key)
    .map((node) => node.type),
}));

export function Palette({
  search,
  drag,
  add,
  close,
}: {
  search: RefObject<HTMLInputElement | null>;
  drag: PaletteDrag;
  add: (kind: PlaygroundKind) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const { favorites, recent, toggle, load } = usePalettePreferences();
  useEffect(load, [load]);
  const { handlers, ghost } = usePaletteDrag(drag, add);
  const term = query.trim().toLowerCase();
  const groups = term
    ? catalog.map(({ title, kinds }) => ({
        title,
        kinds: kinds.filter((kind) =>
          `${definitions[kind].name} ${descriptions[kind]} ${title}`
            .toLowerCase()
            .includes(term),
        ),
      }))
    : [
        { title: "Favorites", kinds: favorites },
        {
          title: "Recently used",
          kinds: recent.filter((kind) => !favorites.includes(kind)),
        },
        ...catalog,
      ];

  function clear() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <section aria-label="Node palette" className={s.palette}>
      {ghost}
      <div className={s.head}>
        <div className={s.heading}>
          <h2>Nodes</h2>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Close nodes"
            onClick={close}
          >
            <X />
          </Button>
        </div>
        <div className={s.search}>
          <Search size={15} />
          <Input
            ref={search}
            placeholder="Search nodes"
            aria-label="Search nodes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                e.stopPropagation();
                clear();
              }
            }}
          />
          {query && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear search"
              onClick={clear}
            >
              <X />
            </Button>
          )}
        </div>
      </div>
      <div className={s.list} key={term}>
        {groups.map(({ title, kinds }) => {
          if (!kinds.length) return null;
          const open = !!term || !collapsed.includes(title);
          const label = (
            <>
              {title}
              <span>{kinds.length}</span>
            </>
          );
          return (
            <div className={s.group} key={title}>
              <h3>
                {term ? (
                  label
                ) : (
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() =>
                      setCollapsed(
                        open
                          ? [...collapsed, title]
                          : collapsed.filter((t) => t !== title),
                      )
                    }
                  >
                    <ChevronRight size={14} />
                    {title === "Favorites" && <Star size={13} />}
                    {title === "Recently used" && <Clock3 size={13} />}
                    {label}
                  </button>
                )}
              </h3>
              {open &&
                kinds.map((kind) => {
                  const { name } = definitions[kind];
                  const favorite = favorites.includes(kind);
                  const action = favorite
                    ? `Remove ${name} from favorites`
                    : `Favorite ${name}`;
                  return (
                    <div className={s.row} key={kind}>
                      <button
                        type="button"
                        className={s.choice}
                        {...handlers(kind)}
                        title={`${descriptions[kind]} · Drag onto the canvas or click to add`}
                        aria-label={`Add ${name}`}
                      >
                        <Glyph kind={kind} />
                        <span>
                          {name}
                          <small>{descriptions[kind]}</small>
                        </span>
                        <Plus size={15} />
                      </button>
                      <button
                        className={s.star}
                        type="button"
                        title={action}
                        aria-label={action}
                        onClick={() => toggle(kind)}
                        data-favorite={favorite}
                      >
                        <Star
                          size={14}
                          fill={favorite ? "currentColor" : "none"}
                        />
                      </button>
                    </div>
                  );
                })}
            </div>
          );
        })}
        {!groups.some((group) => group.kinds.length) && (
          <div className={s.empty} role="status">
            No matching nodes
            <Button variant="link" size="sm" onClick={clear}>
              Clear search
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
