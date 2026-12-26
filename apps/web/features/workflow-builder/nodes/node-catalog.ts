import { definitions } from "@workflow/node-definitions";

const categories = {
  triggers: "Triggers",
  integrations: "Integrations",
  transformations: "Transformations",
  "flow-control": "Flow control",
  outputs: "Outputs",
};
export const catalog = Object.entries(categories).map(([key, title]) => ({
  title,
  kinds: Object.values(definitions)
    .filter((node) => node.category === key)
    .map((node) => node.type),
}));
