import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@workflow/ui";
import { useState } from "react";
import s from "./data-viewer.module.css";
import { JsonBlock } from "./JsonBlock";

export function dataRows(value: unknown): Record<string, unknown>[] {
  const items = Array.isArray(value) ? value : [value];
  return items.map((item) =>
    item !== null && typeof item === "object" && !Array.isArray(item)
      ? (item as Record<string, unknown>)
      : { value: item },
  );
}
function type(value: unknown) {
  return Array.isArray(value)
    ? `Array (${value.length})`
    : value === null
      ? "null"
      : typeof value;
}
function Schema({
  name,
  value,
  depth = 0,
}: {
  name: string;
  value: unknown;
  depth?: number;
}) {
  const [open, setOpen] = useState(depth === 0);
  const [limit, more] = useState(30);
  if (value === null || typeof value !== "object")
    return (
      <div className={s.leaf}>
        <b>{name}</b>
        <small>{type(value)}</small>
        <code>{JSON.stringify(value)}</code>
      </div>
    );
  const entries = open ? Object.entries(value) : [];
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {name} <small>{type(value)}</small>
      </summary>
      {depth < 12 ? (
        <div className={s.tree}>
          {entries.slice(0, limit).map(([key, item]) => (
            <Schema key={key} name={key} value={item} depth={depth + 1} />
          ))}
          {entries.length > limit && (
            <Button size="sm" variant="ghost" onClick={() => more(limit + 30)}>
              Show more
            </Button>
          )}
        </div>
      ) : (
        <span>Open JSON to inspect deeper fields.</span>
      )}
    </details>
  );
}
function Table({ value }: { value: unknown }) {
  const rows = dataRows(value);
  const [page, setPage] = useState(0);
  const start =
    Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1)) * 25;
  const visible = rows.slice(start, start + 25);
  const columns = [...new Set(visible.flatMap((row) => Object.keys(row)))];

  return (
    <>
      {!columns.length ? (
        <p>No fields on this page.</p>
      ) : (
        <div className={s.scroll}>
          <table>
            <thead>
              <tr>
                {columns.map((key) => (
                  <th key={key}>{key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: Read-only JSON arrays can contain identical rows.
                <tr key={start + i}>
                  {columns.map((key) => (
                    <td key={key}>
                      {Object.hasOwn(row, key) ? JSON.stringify(row[key]) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 25 && (
        <div className={s.pages}>
          <Button
            size="sm"
            variant="ghost"
            disabled={!start}
            onClick={() => setPage(start / 25 - 1)}
          >
            Previous
          </Button>
          {start + 1}–{start + visible.length} of {rows.length}
          <Button
            size="sm"
            variant="ghost"
            disabled={start + 25 >= rows.length}
            onClick={() => setPage(start / 25 + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}
export function DataViewer({
  value,
  label,
}: {
  value: unknown;
  label: string;
}) {
  return (
    <Tabs defaultValue="Schema" className={s.viewer}>
      <TabsList aria-label={`${label} format`}>
        {["Schema", "Table", "JSON"].map((mode) => (
          <TabsTrigger value={mode} key={mode}>
            {mode}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="Schema">
        <Schema name={label} value={value} />
      </TabsContent>
      <TabsContent value="Table">
        <Table value={value} />
      </TabsContent>
      <TabsContent value="JSON">
        <JsonBlock label={label} value={value} />
      </TabsContent>
    </Tabs>
  );
}
