import type { Edge } from "@xyflow/react";
import type { Dispatch, SetStateAction } from "react";
import { canConnect, type Tile, wire } from "../utils/graph";
export function useConnections(
  nodes: Tile[],
  edges: Edge[],
  setEdges: Dispatch<SetStateAction<Edge[]>>,
  changed: () => void,
  setError: (message: string) => void,
) {
  function connect(source: string, target: string, port: string) {
    if (edges.length >= 80) {
      setError("Use up to 80 connections.");
      return;
    }
    if (!canConnect(nodes, edges, source, target, port)) {
      setError(
        "Choose an unused input and avoid loops. Use Merge for multiple inputs.",
      );
      return;
    }
    setEdges((prev) => [...prev, wire(source, target, port)]);
    changed();
  }
  function removeEdge(id: string) {
    setEdges((prev) => prev.filter((e) => e.id !== id));
    changed();
  }
  return { connect, removeEdge };
}
