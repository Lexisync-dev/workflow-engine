import { Button } from "@workflow/ui";
import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { testWorkflow } from "../../../lib/api/actions";
import { apiMessage } from "../../../lib/query/client";
import { useApiMutation } from "../../../lib/query/useApi";
import { testSnapshot } from "../expressions/expression-preview";
import type { Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { nodeTestGraph, pinnedPath, testThroughGraph } from "./node-test";

export function useNodeTest(
  node: Tile,
  value: unknown,
  through: boolean,
  sample: string,
  showOutput: () => void,
  pin?: string,
) {
  const nodes = useBuilderStore((s) => s.nodes);
  const edges = useBuilderStore((s) => s.edges);
  const source = useBuilderStore((s) => s.preview.source);
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  const [testedSource, setTestedSource] = useState<string>();
  const test = useApiMutation(testWorkflow);
  let graph: ReturnType<typeof nodeTestGraph>;
  try {
    if (through && pin)
      graph = pinnedPath(node.id, { nodes, edges }, pin, value);
    else if (through)
      graph = testThroughGraph(node.id, { nodes, edges }, sample);
    else if (value === undefined)
      throw Error("Select a single input to test this node.");
    else graph = nodeTestGraph(node, value);
  } catch (error) {
    return {
      reason: error instanceof Error ? error.message : "Check test input.",
    };
  }
  const matches =
    test.variables &&
    JSON.stringify(test.variables[0]) === JSON.stringify(graph) &&
    testedSource === (through ? "through" : source);
  const data = matches ? test.data : undefined;
  const snapshot = data && testSnapshot(graph, data);
  if (snapshot) snapshot.label = through ? "Path test" : "Isolated test";
  return {
    through,
    pending: test.isPending,
    run: () => {
      setTestedSource(through ? "through" : source);
      test.mutate([graph], {
        onSuccess(result) {
          if (!through || pin) return;
          const path = testSnapshot(graph, result);
          path.label = `Test through ${node.data.label || node.id}`;
          setPreview({ source: "path", path });
        },
      });
      showOutput();
    },
    snapshot,
    data,
    error:
      matches && test.error
        ? apiMessage(test.error, "Node test failed.")
        : undefined,
  };
}

export function NodeTest({ test }: { test: ReturnType<typeof useNodeTest> }) {
  if (test.reason) return <p className="my-2 text-xs">{test.reason}</p>;
  return (
    <Button size="sm" disabled={test.pending} onClick={test.run}>
      <FlaskConical />
      {test.pending
        ? "Testing…"
        : test.through
          ? "Test through node"
          : "Test node"}
    </Button>
  );
}
