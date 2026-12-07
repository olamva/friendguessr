import { expect, test } from "vitest";
import { nameOf } from "./client";

const room = {
  players: [
    { id: "a", name: "Kari Nordmann", profileUrl: "", importStatus: "imported" as const },
    { id: "b", name: "Kari Lie Hansen", profileUrl: "", importStatus: "imported" as const },
    { id: "c", name: "Per Olsen", profileUrl: "", importStatus: "imported" as const },
  ],
};

test("shows the first name, and the last-name initial when a first name is shared", () => {
  expect(["a", "b", "c"].map((id) => nameOf(room, id))).toEqual(["Kari N.", "Kari H.", "Per"]);
});
