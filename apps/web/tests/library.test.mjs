import { expect, test } from "bun:test";
import { libraryRows } from "../app/library";

test("active publications remain visible while a newer draft exists", () => {
  const entries = [
    { name: "Orders", published: false, activeVersionNo: 1 },
    { name: "Alerts", published: true, activeVersionNo: null },
  ];
  expect(libraryRows(entries, " ORD ", "active", "recent")).toEqual([
    entries[0],
  ]);
  expect(libraryRows(entries, "", "draft", "recent")).toEqual([entries[0]]);
  expect(libraryRows(entries, "", "published", "recent")).toEqual([entries[1]]);
  expect(libraryRows(entries, "", "all", "name")[0].name).toBe("Alerts");
  expect(entries[0].name).toBe("Orders");
});
