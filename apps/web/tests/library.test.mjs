import { expect, test } from "bun:test";
import { libraryRows } from "../features/workflows/library";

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

test("organizes folders and tags separately and sorts recent opens", async () => {
  const { personalRows, tags } = await import("../features/workflows/library");
  const rows = [{ id: "a" }, { id: "b" }];
  const prefs = {
    a: { opened: 1, tags: tags("ops, ops, "), favorite: true },
    b: { opened: 2, folder: "ops" },
  };
  expect(prefs.a.tags).toEqual(["ops"]);
  expect(personalRows(rows, prefs, "recent")[0].id).toBe("b");
  expect(personalRows(rows, prefs, "tag:ops")).toEqual([rows[0]]);
  expect(personalRows(rows, prefs, "folder:ops")).toEqual([rows[1]]);
  expect(personalRows(rows, prefs, "favorites")).toEqual([rows[0]]);
});
