import { outputPorts } from "@workflow/node-definitions";
import { Button, Input, Textarea, toast } from "@workflow/ui";
import { useState } from "react";
import { applyFixture } from "../expressions/expression-preview";
import type { Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
export function Fixtures({
  node,
  input,
  output,
}: {
  node: Tile;
  input: unknown;
  output: unknown;
}) {
  const state = useBuilderStore((s) => s.preview);
  const set = useBuilderStore((s) => s.actions.setPreview);
  const fixtures = state.fixtures ?? [];
  const ports = outputPorts(node.data.kind, node.data.config).map((p) => p.id);
  const [name, title] = useState("");
  const [sample, change] = useState(() => JSON.stringify(input ?? {}, null, 2));
  const [mock, edit] = useState(() =>
    JSON.stringify(output ?? { [ports[0] ?? "out"]: {} }, null, 2),
  );
  function apply() {
    try {
      const next = applyFixture(state, node.id, sample, mock, ports);
      const rest = fixtures.filter(
        (f) => f.node !== node.id || f.name !== name.trim(),
      );
      if (rest.length >= 20)
        return toast.error("Remove a fixture first (20 per tab).");
      set({
        ...next,
        fixtures: [
          ...rest,
          { node: node.id, name: name.trim(), input: sample, output: mock },
        ],
      });
      toast.success("Fixture pinned for previews");
    } catch {
      toast.error(
        "Use a valid input object and JSON keyed by available output ports.",
      );
    }
  }
  return (
    <details className="my-3 rounded border p-2 text-xs">
      <summary className="cursor-pointer font-medium">
        Test fixtures · {fixtures.filter((f) => f.node === node.id).length}
      </summary>
      <div className="mt-2 grid gap-2">
        <p>
          Tab only. Load a fixture, then pin it to replace this node’s preview
          data. Published runs ignore pins.
        </p>
        {fixtures
          .filter((f) => f.node === node.id)
          .map((f) => (
            <div key={f.name} className="flex justify-between gap-2">
              <button
                type="button"
                className="truncate underline"
                onClick={() => {
                  title(f.name);
                  change(f.input);
                  edit(f.output);
                }}
              >
                {f.name}
              </button>
              <button
                type="button"
                onClick={() =>
                  set({ fixtures: fixtures.filter((x) => x !== f) })
                }
              >
                Remove
              </button>
            </div>
          ))}
        <Input
          aria-label="Fixture name"
          placeholder="Fixture name"
          maxLength={48}
          value={name}
          onChange={(e) => title(e.target.value)}
        />
        <label htmlFor="fixture-input">
          Input
          <Textarea
            id="fixture-input"
            className="font-mono"
            value={sample}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <label htmlFor="fixture-output">
          Output by port · {ports.join(", ")}
          <Textarea
            id="fixture-output"
            className="font-mono"
            value={mock}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <Button
          size="sm"
          disabled={!name.trim() || !ports.length}
          onClick={apply}
        >
          {fixtures.some((f) => f.node === node.id && f.name === name.trim())
            ? "Update and pin"
            : "Save and pin"}
        </Button>
        {state.pinned && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => set({ pinned: undefined, source: "sample" })}
          >
            Clear all pins
          </Button>
        )}
      </div>
    </details>
  );
}
