export const comparisons = {
  equals: "Equals",
  notEquals: "Does not equal",
  contains: "Contains",
  startsWith: "Starts with",
  gt: "Greater than",
  gte: "At least",
  lt: "Less than",
  lte: "At most",
};

export const filterOperators = {
  ...comparisons,
  before: "Date before",
  after: "Date after",
};
export type Operator = keyof typeof filterOperators;

// Calendar dates are UTC. Require a zone for times so browser and worker agree.
export function instant(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.test(
      value,
    )
  )
    return NaN;
  const day = value.slice(0, 10);
  const midnight = Date.parse(day);
  if (
    !Number.isFinite(midnight) ||
    new Date(midnight).toISOString().slice(0, 10) !== day
  )
    return NaN;
  return Date.parse(value);
}

export function acceptsOperand(operator: Operator, value: unknown) {
  switch (operator) {
    case "before":
    case "after":
      return Number.isFinite(instant(value));
    case "contains":
    case "startsWith":
      return typeof value === "string";
    case "equals":
    case "notEquals":
      return (
        value === null ||
        typeof value === "string" ||
        typeof value === "boolean" ||
        Number.isFinite(value)
      );
    default:
      return Number.isFinite(value);
  }
}

export function compare(
  actual: unknown,
  operator: Operator,
  expected: unknown,
): boolean {
  if (
    !acceptsOperand(operator, expected) ||
    actual === undefined ||
    (actual !== null && typeof actual === "object")
  )
    return false;
  switch (operator) {
    case "equals":
      return actual === expected;
    case "notEquals":
      return actual !== expected;
    case "contains":
      return typeof actual === "string" && actual.includes(String(expected));
    case "startsWith":
      return typeof actual === "string" && actual.startsWith(String(expected));
    case "before":
      return instant(actual) < instant(expected);
    case "after":
      return instant(actual) > instant(expected);
    default:
      if (typeof actual !== "number" || typeof expected !== "number")
        return false;
      switch (operator) {
        case "gt":
          return actual > expected;
        case "gte":
          return actual >= expected;
        case "lt":
          return actual < expected;
        case "lte":
          return actual <= expected;
      }
  }
}
