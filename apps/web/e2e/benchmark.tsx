// Synthetic rendering only. Do not relax the 40-node workflow contract.
import { ReactFlow } from "@xyflow/react";
import { createRoot } from "react-dom/client";

const count = Number(document.body.dataset.size);
const nodes = Array.from({ length: count }, (_, index) => ({
  id: String(index),
  position: { x: (index % 20) * 245, y: Math.floor(index / 20) * 125 },
  width: 185,
  height: 68,
  data: { label: `Transform ${index}` },
}));
const edges = nodes
  .slice(1)
  .map(({ id }, i) => ({ id, source: String(i), target: id }));
const started = performance.now();
createRoot(document.body.appendChild(document.createElement("div"))).render(
  <div style={{ height: 720, width: 1200 }}>
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onlyRenderVisibleElements
      onInit={(flow) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(async () => {
            document.body.dataset.mount = String(
              Math.round(performance.now() - started),
            );
            const time = performance.now();
            await flow.setViewport({
              x: -16 * 245,
              y: -Math.floor((count - 1) / 20) * 125,
              zoom: 1,
            });
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                document.body.dataset.pan = String(
                  Math.round(performance.now() - time),
                );
              }),
            );
          }),
        );
      }}
    />
  </div>,
);
