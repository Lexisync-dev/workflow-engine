import type { PlaygroundResult } from "@workflow/contracts";
import {
  Button,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import { ChevronDown, SquareTerminal } from "lucide-react";
import s from "./builder.module.css";
import type { Tile } from "./graph";
export function Results({
  result,
  error,
  busy,
  close,
  nodes,
}: {
  result?: PlaygroundResult;
  error: string;
  busy: boolean;
  close: () => void;
  nodes: Tile[];
}) {
  return (
    <section className={s.results} aria-label="Execution results">
      <div className={s.heading}>
        <h2>
          <SquareTerminal size={18} />
          Execution results
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Collapse results"
          onClick={close}
        >
          <ChevronDown />
        </Button>
      </div>
      <div className={s.body} aria-live="polite">
        {busy ? (
          <div className={s.empty}>
            <Spinner />
            Testing workflow…
          </div>
        ) : error ? (
          <p role="alert" className="p-5 text-sm text-destructive">
            {error}
          </p>
        ) : result ? (
          <Tabs defaultValue="output" className="px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TabsList variant="line">
                <TabsTrigger value="output">Output</TabsTrigger>
                <TabsTrigger value="steps">
                  Steps ({result.attempts.length})
                </TabsTrigger>
              </TabsList>
              <span className="text-sm capitalize">
                {result.status} · {result.durationMs} ms
              </span>
            </div>
            {result.errorMessage && (
              <p className="text-sm text-destructive">{result.errorMessage}</p>
            )}
            <TabsContent value="output">
              <pre>{JSON.stringify(result.output, null, 2)}</pre>
            </TabsContent>
            <TabsContent value="steps">
              {result.attempts.map((attempt) => (
                <details className="mb-2 text-sm" key={attempt.nodeKey}>
                  <summary className="cursor-pointer">
                    {nodes.find((node) => node.id === attempt.nodeKey)?.data
                      .label || attempt.nodeKey}{" "}
                    · {attempt.status}
                  </summary>
                  <pre>{JSON.stringify(attempt.output, null, 2)}</pre>
                </details>
              ))}
            </TabsContent>
          </Tabs>
        ) : (
          <div className={s.empty}>
            <SquareTerminal size={28} />
            <strong>No results yet</strong>
            <span>Test your workflow to see output and steps here.</span>
          </div>
        )}
      </div>
    </section>
  );
}
