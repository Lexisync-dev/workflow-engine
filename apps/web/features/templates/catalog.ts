import { example, tile, wire } from "../workflow-builder/model/graph";
import { orderStarter } from "../workflow-builder/model/order-starter";

function estimate() {
  const start = tile("manual", "estimate", 0, 0, "Project estimate");
  start.data.config.json = '{"hours":16,"hourlyRate":75}';
  const cost = tile("set", "cost", 260, 0, "Copy hours");
  cost.data.config = {
    field: "cost",
    valueMode: "expression",
    value: "{{ $json.hours }}",
  };
  const rate = tile("math", "rate", 520, 0, "Apply hourly rate");
  rate.data.config = {
    field: "cost",
    operator: "multiply",
    valueMode: "expression",
    value: "{{ $json.hourlyRate }}",
  };
  return {
    name: "Project cost",
    nodes: [start, cost, rate, tile("output", "quote", 780, 0, "Quote")],
    edges: [
      wire("estimate", "cost"),
      wire("cost", "rate"),
      wire("rate", "quote"),
    ],
  };
}
export const templates = [
  {
    create: estimate,
    description:
      "Multiply estimated hours by an hourly rate using expressions.",
  },
  {
    create: example,
    description:
      "Route orders to standard or priority queues based on their total.",
  },
  {
    create: orderStarter,
    description:
      "Calculate shipping and gift wrap, merge branches and generate a receipt.",
  },
];
