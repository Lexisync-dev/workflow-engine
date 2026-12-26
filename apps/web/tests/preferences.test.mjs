import { expect, test } from "bun:test";
import { opensCommands } from "../components/layout/command-shortcut";
import { defaults, parsePreferences } from "../lib/stores/preferences";

test("malformed preferences cannot enable autosave or an unsupported shortcut", () => {
  expect(parsePreferences("broken")).toEqual(defaults);
  expect(
    parsePreferences(
      '{"delay":0,"automatic":"yes","zone":"none","shortcut":"s"}',
    ),
  ).toEqual(defaults);
  expect(opensCommands({ key: "J", ctrlKey: true }, "j")).toBe(true);
  expect(opensCommands({ key: "K", ctrlKey: true }, "j")).toBe(false);
});
