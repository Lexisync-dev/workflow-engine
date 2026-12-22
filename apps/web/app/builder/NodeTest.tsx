import { Button } from "@workflow/ui";
import { FlaskConical } from "lucide-react";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation } from "../../lib/api/useApi";
import { testWorkflow } from "./actions";
import { DataViewer } from "./DataViewer";
import type { Tile } from "./graph";
import { nodeTestGraph } from "./node-test";

export function NodeTest({ node, value }: { node: Tile; value: unknown }) {
  const test = useApiMutation(testWorkflow);
  let graph: ReturnType<typeof nodeTestGraph>;
  try {
    graph = nodeTestGraph(node, value);
  } catch (error) {
    return (
      <p className="my-2 text-xs">
        {error instanceof Error ? error.message : "Check test input."}
      </p>
    );
  }
  const result = test.data?.attempts.find((a) => a.nodeKey === node.id);
  return (
    <div className="my-3 space-y-2">
      <Button
        size="sm"
        disabled={test.isPending}
        onClick={() => test.mutate([graph])}
      >
        <FlaskConical />
        {test.isPending ? "Testing…" : "Test node"}
      </Button>
      {test.error && (
        <p role="alert">{apiMessage(test.error, "Node test failed.")}</p>
      )}
      {test.data && (
        <p role="status">
          Isolated test · {test.data.status} · {test.data.durationMs} ms
        </p>
      )}
      {test.data?.errorMessage && <p role="alert">{test.data.errorMessage}</p>}
      {result?.output && (
        <DataViewer value={result.output} label="Test output" />
      )}
    </div>
  );
}
