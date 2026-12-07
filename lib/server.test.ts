import { describe, expect, it } from "vitest";
import { keys, loadRoom, saveRoom } from "./server";
import { store } from "./store";
import type { Room } from "./types";

const room = (code: string): Room => ({
  code,
  adminKey: "key",
  phase: "lobby",
  round: 0,
  players: [{ id: "ola", name: "Ola", profileUrl: "https://www.facebook.com/ola" }],
  turns: [],
  current: 0,
  tiebreakPoints: {},
});

const join = (code: string, id: string, at: number) =>
  store.hsetnx(keys.joins(code), id, JSON.stringify({ name: id, profileUrl: `https://www.facebook.com/${id}`, at }));

describe("loadRoom", () => {
  it("keeps a phone join that arrives while the admin saves the room", async () => {
    await saveRoom(room("JOIN"));
    const admin = await loadRoom("JOIN");
    await join("JOIN", "kari", 2);
    await join("JOIN", "per", 1);
    await saveRoom({ ...admin!, phase: "leaderboard" });
    const loaded = await loadRoom("join");
    expect(loaded?.phase).toBe("leaderboard");
    expect(loaded?.players.map((p) => p.id)).toEqual(["ola", "per", "kari"]);
  });

  it("does not list a player twice when the admin room already has the joined player", async () => {
    await saveRoom(room("TWIN"));
    await join("TWIN", "kari", 1);
    await saveRoom((await loadRoom("TWIN"))!);
    expect((await loadRoom("TWIN"))?.players.map((p) => p.id)).toEqual(["ola", "kari"]);
  });
});

describe("store.hsetnx", () => {
  it("keeps the first vote, so a voter cannot change it", async () => {
    expect(await store.hsetnx("votes", "kari", "ola")).toBe(true);
    expect(await store.hsetnx("votes", "kari", "per")).toBe(false);
    expect(await store.hgetall("votes")).toEqual({ kari: "ola" });
  });
});
