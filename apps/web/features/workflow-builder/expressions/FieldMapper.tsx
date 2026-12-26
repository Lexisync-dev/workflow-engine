import { Button, Input, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { ArrowLeft, ChevronRight, GripVertical } from "lucide-react";
import { useState } from "react";
import type { PreviewSnapshot } from "./expression-preview";
import s from "./field-mapper.module.css";
import {
  mappingSources,
  outputFields,
  pageSize,
  type Upstream,
} from "./field-mapping";

export function FieldMapper({
  upstream,
  snapshot,
  insert,
  drag,
}: {
  upstream: Upstream[];
  snapshot?: PreviewSnapshot;
  insert: (path: string) => void;
  drag: (path: string | null, transfer?: DataTransfer) => void;
}) {
  const [id, select] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [search, filter] = useState("");
  const [page, setPage] = useState(0);
  const sources = snapshot ? mappingSources(upstream, snapshot) : [];
  if (snapshot?.inputs.has(""))
    sources.push({ id: "", label: "Current input · $json" });
  const source = sources.find((node) => node.id === id) ?? sources[0];
  if (!source || !snapshot)
    return (
      <p className={s.empty}>
        {!upstream.length
          ? "Connect an upstream node to map its fields."
          : snapshot
            ? "No connected node has a recorded output in this snapshot."
            : "Run Test or choose Use for previews in History to map previous outputs."}
      </p>
    );
  const root = !source.id ? "$json" : `$node['${source.id}'].json`;
  const parent = root + steps.join("");
  const { fields, more } = outputFields(
    snapshot,
    upstream,
    parent,
    search,
    page,
  );
  function browse(next: string[]) {
    setSteps(next);
    filter("");
    setPage(0);
  }
  function row(path: string, key: string, type: string) {
    return (
      <button
        type="button"
        draggable
        className={s.field}
        title={path}
        aria-label={`Insert ${path}`}
        onDragStart={(event) => drag(path, event.dataTransfer)}
        onDragEnd={() => drag(null)}
        onClick={() => insert(path)}
      >
        <GripVertical size={14} />
        <span>{key}</span>
        <small>{type}</small>
      </button>
    );
  }
  return (
    <section aria-label="Map output fields" className={s.mapper}>
      <div className={s.heading}>
        Map a field <small>{snapshot.label}</small>
      </div>
      <NativeSelect
        aria-label="Output node"
        value={source.id}
        onChange={(e) => {
          select(e.target.value);
          browse([]);
        }}
      >
        {sources.map((n) => (
          <NativeSelectOption key={n.id} value={n.id}>
            {n.label || n.id}
            {n.id && n.label && n.label !== n.id ? ` · ${n.id}` : ""}
          </NativeSelectOption>
        ))}
        {upstream
          .filter((n) => !snapshot.outputs.has(n.id))
          .map((n) => (
            <NativeSelectOption key={n.id} value={n.id} disabled>
              {n.label || n.id} · no output
            </NativeSelectOption>
          ))}
      </NativeSelect>
      {row(root, source.id ? "Entire output" : "Entire input", "object")}
      {steps.length > 0 && (
        <button
          type="button"
          className={s.back}
          title={parent}
          onClick={() => browse(steps.slice(0, -1))}
        >
          <ArrowLeft size={14} /> <span>json{steps.join("")}</span>
        </button>
      )}
      <Input
        type="search"
        aria-label="Filter output fields"
        placeholder="Filter fields"
        value={search}
        onChange={(e) => {
          filter(e.target.value);
          setPage(0);
        }}
      />
      <div className={s.rows} key={`${parent}:${page}:${search}`}>
        {fields.map(({ key, type, path, insert }) => (
          <div key={key} className={s.row}>
            {row(path, key, type)}
            {(type === "array" || type === "object") && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Explore ${key}`}
                onClick={() => browse([...steps, insert])}
              >
                <ChevronRight />
              </Button>
            )}
          </div>
        ))}
        {!fields.length && (
          <small>
            {search
              ? "No matching fields."
              : "No mappable fields at this level."}
          </small>
        )}
      </div>
      {(page > 0 || more) && (
        <div className={s.heading}>
          <Button
            size="sm"
            variant="ghost"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <small>
            {page * pageSize + 1}–{page * pageSize + fields.length}
          </small>
          <Button
            size="sm"
            variant="ghost"
            disabled={!more}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
      <small>
        Drag or click to insert. Select text in Value to replace it.
      </small>
    </section>
  );
}
