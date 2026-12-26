import { expect, test } from "bun:test";
import { opensCommands } from "../components/layout/command-shortcut";

test("command shortcut respects composition and keyboard ownership", () => {
  for (const modifier of ["ctrlKey", "metaKey"]) {
    const key = { key: "K", [modifier]: true };
    expect(opensCommands(key)).toBe(true);
    for (const blocker of [
      "defaultPrevented",
      "isComposing",
      "repeat",
      "altKey",
      "shiftKey",
    ])
      expect(opensCommands({ ...key, [blocker]: true })).toBe(false);
  }
  expect(opensCommands({ key: "k" })).toBe(false);
});
