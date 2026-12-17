import type { EditorState } from "../hooks/useWorkflow";
import styles from "../playground.module.css";
import { catalog, kinds } from "../utils/graph";
export function NodePalette({
  nodes,
  add,
}: Pick<EditorState, "nodes" | "add">) {
  return (
    <div>
      <h2>Add node</h2>
      <div className={styles.palette}>
        {kinds.map((k) => {
          const { icon: Icon, name, color } = catalog[k];
          return (
            <button
              key={k}
              type="button"
              className="outline"
              disabled={
                nodes.length >= 40 ||
                (k === "manual" && nodes.some((n) => n.data.kind === "manual"))
              }
              onClick={() => add(k)}
            >
              <Icon size={17} color={color} />
              {name}
            </button>
          );
        })}
      </div>
      <p>Drag between ports or select a node to connect it below.</p>
    </div>
  );
}
