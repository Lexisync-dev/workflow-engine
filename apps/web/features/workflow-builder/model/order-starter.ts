import type { PlaygroundKind } from "@workflow/contracts";
import { type Draft, tile, wire } from "./graph";

export const orderStarterName = "Order fulfillment";

export function orderStarter(): Draft {
  // Use integer cents throughout. Each branch writes its own field so the merge
  // doesn't depend on which incoming edge is processed last.
  function step(
    kind: PlaygroundKind,
    id: string,
    label: string,
    column: number,
    row: number,
    config: Record<string, string> = {},
  ) {
    const node = tile(kind, id, column * 255, row * 144, label);
    Object.assign(node.data.config, config);
    return node;
  }
  const order = {
    orderId: "ORD-1042",
    unitCents: 3200,
    quantity: 4,
    giftWrap: true,
  };
  return {
    name: orderStarterName,
    nodes: [
      step("manual", "order", "New order", 0, 2.5, {
        json: JSON.stringify(order, null, 2),
      }),
      step("set", "price", "Unit price", 1, 2.5, {
        field: "totalCents",
        valueMode: "expression",
        value: "{{ $json.unitCents }}",
      }),
      step("math", "subtotal", "Subtotal", 2, 2.5, {
        field: "totalCents",
        operator: "multiply",
        valueMode: "expression",
        value: "{{ $json.quantity }}",
      }),
      step("condition", "shipping", "Free shipping?", 3, 0.5, {
        field: "totalCents",
        operator: "gte",
        value: "10000",
      }),
      step("set", "free", "Free shipping", 4, 0, {
        field: "shippingCents",
        value: "0",
      }),
      step("set", "standard", "Standard fee", 4, 1, {
        field: "shippingCents",
        value: "795",
      }),
      step("condition", "wrap", "Gift wrap?", 3, 2.5, {
        field: "giftWrap",
        operator: "equals",
        value: "true",
      }),
      step("set", "gift", "Gift box", 4, 2, {
        field: "wrapCents",
        value: "350",
      }),
      step("set", "plain", "Plain box", 4, 3, {
        field: "wrapCents",
        value: "0",
      }),
      step("condition", "review", "High value?", 3, 4.5, {
        field: "totalCents",
        operator: "gte",
        value: "50000",
      }),
      step("set", "hold", "Manual review", 4, 4, {
        field: "route",
        value: "review",
      }),
      step("set", "ready", "Ready to ship", 4, 5, {
        field: "route",
        value: "fulfillment",
      }),
      step("merge", "combine", "Order details", 5, 2.5),
      step("math", "freight", "Add shipping", 6, 2.5, {
        field: "totalCents",
        operator: "add",
        valueMode: "expression",
        value: "{{ $json.shippingCents }}",
      }),
      step("math", "packing", "Add wrapping", 7, 2.5, {
        field: "totalCents",
        operator: "add",
        valueMode: "expression",
        value: "{{ $json.wrapCents }}",
      }),
      step("set", "summary", "Build receipt", 8, 2.5, {
        field: "receipt",
        valueMode: "expression",
        value:
          "{{ $json.orderId }} · {{ $node['subtotal'].json.totalCents }} cents subtotal · {{ $json.totalCents }} cents total · {{ $json.route }}",
      }),
      step("output", "receipt", "Receipt", 9, 2.5),
    ],
    edges: [
      wire("order", "price"),
      wire("price", "subtotal"),
      wire("subtotal", "shipping"),
      wire("subtotal", "wrap"),
      wire("subtotal", "review"),
      wire("shipping", "free", "yes"),
      wire("shipping", "standard", "no"),
      wire("wrap", "gift", "yes"),
      wire("wrap", "plain", "no"),
      wire("review", "hold", "yes"),
      wire("review", "ready", "no"),
      ...["free", "standard", "gift", "plain", "hold", "ready"].map((id) =>
        wire(id, "combine"),
      ),
      wire("combine", "freight"),
      wire("freight", "packing"),
      wire("packing", "summary"),
      wire("summary", "receipt"),
    ],
  };
}
