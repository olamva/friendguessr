import { describe, expect, it } from "vitest";
import { buildRound, pickMystery, scoreboard, tiebreakWinner, tiedGroup } from "./game";
import type { Friend, FriendData, Player, Turn } from "./types";

const player = (id: string, name: string): Player => ({ id, name, profileUrl: `https://www.facebook.com/${id}` });
const friend = (id: string, name: string): Friend => ({ id, name });
const data = (friends: Friend[], family: Friend[] = []): FriendData => ({ friends, family });

const ola = player("ola", "Ola Nordmann");
const kari = player("kari", "Kari Hansen");
const per = player("per", "Per Berg");

describe("buildRound", () => {
  it("skips people used in an earlier game", () => {
    const all = { ola: data([friend("x", "Tor Lund"), friend("y", "Liv Aas")]) };
    const mysteryWith = (exclude: string[]) => buildRound([ola, kari], all, [], 1, () => 0, exclude)[0].mystery.id;
    expect([mysteryWith(["x"]), mysteryWith(["y"])]).toEqual(["y", "x"]);
  });
});

describe("pickMystery", () => {
  it.each([
    ["a family member", data([friend("mor", "Anne Lie")], [friend("mor", "Anne Lie")])],
    ["someone with the same last name", data([friend("x", "Siri Nordmann")])],
    ["someone with the same name as a middle name", data([friend("x", "Siri Nordmann Dahl")])],
    ["a surname that differs only in diacritics", data([friend("x", "Siri Nórdmann")])],
    ["another player", data([friend("kari", "Kari Hansen")])],
    ["a friend of the rival", data([friend("shared", "Tor Lund")])],
  ])("skips %s", (_, own) => {
    const all = { ola: own, kari: data([friend("shared", "Tor Lund")]) };
    expect(pickMystery("ola", ["kari"], [ola, kari], all, new Set())).toBeUndefined();
  });

  it("skips people used earlier in the game", () => {
    const all = { ola: data([friend("x", "Tor Lund")]) };
    expect(pickMystery("ola", ["kari"], [ola, kari], all, new Set(["x"]))).toBeUndefined();
  });

  it("prefers people that no other player knows", () => {
    const all = {
      ola: data([friend("mutual", "Tor Lund"), friend("solo", "Liv Aas")]),
      per: data([friend("mutual", "Tor Lund")]),
    };
    expect(pickMystery("ola", ["kari"], [ola, kari, per], all, new Set(), () => 0)?.id).toBe("solo");
  });

  it("falls back to a mutual friend when no other choice exists", () => {
    const all = { ola: data([friend("mutual", "Tor Lund")]), per: data([friend("mutual", "Tor Lund")]) };
    expect(pickMystery("ola", ["kari"], [ola, kari, per], all, new Set())?.id).toBe("mutual");
  });
});

const many = (prefix: string) => Array.from({ length: 20 }, (_, i) => friend(`${prefix}${i}`, `Person${prefix}${i} Lastname${prefix}${i}`));

describe("buildRound", () => {
  const players = [ola, kari, per, player("liv", "Liv Aas"), player("tor", "Tor Lund")];
  const all = Object.fromEntries(players.map((p) => [p.id, data(many(p.id))]));

  it("gives every player a turn, and one extra turn with an odd count", () => {
    const turns = buildRound(players, all, [], 1);
    expect(turns).toHaveLength(3);
    expect(new Set(turns.flatMap((t) => t.speakers))).toEqual(new Set(players.map((p) => p.id)));
    for (const t of turns) expect(t.speakers).toContain(t.ownerId);
    expect(new Set(turns.map((t) => t.mystery.id)).size).toBe(3);
  });

  it("avoids pairs from earlier rounds", () => {
    const first = buildRound(players.slice(0, 4), all, [], 1);
    const second = buildRound(players.slice(0, 4), all, first, 2);
    const key = (t: Turn) => [...t.speakers].sort().join();
    expect(second.map(key).filter((k) => first.map(key).includes(k))).toEqual([]);
  });

  it("gives the extra turn to a player who has not had one yet", () => {
    const three = players.slice(0, 3);
    const first = buildRound(three, all, [], 1);
    const twice = (turns: Turn[]) => three.map((p) => p.id).filter((id) => turns.filter((t) => t.speakers.includes(id)).length > 1);
    const second = buildRound(three, all, first, 2);
    expect(twice(second)).not.toEqual(twice(first));
  });

  it("uses a player with a hidden list only as the rival", () => {
    const turns = buildRound([ola, kari], { ola: data(many("o")) }, [], 1);
    expect(turns[0].ownerId).toBe("ola");
  });

  it("fails when no pair has a valid mystery person", () => {
    expect(() => buildRound([ola, kari], {}, [], 1)).toThrow();
  });
});

const revealed = (ownerId: string, votes: Record<string, string>, tiebreak = false): Turn => ({
  id: crypto.randomUUID(), round: 1, tiebreak, speakers: ["ola", "kari"], ownerId,
  mystery: friend("x", "X"), status: "revealed", manualVotes: {}, votes,
});

describe("scoreboard", () => {
  it("gives a point per vote received and a point per correct guess, and ignores tiebreaks", () => {
    const turns = [revealed("ola", { per: "ola", "v:a": "kari", "v:b": "ola" }), revealed("ola", { per: "kari" }, true)];
    expect(scoreboard(turns)).toEqual({ ola: 2, kari: 1, per: 1, "v:b": 1 });
  });
});

describe("tiedGroup", () => {
  it.each([
    ["a tie for first", { a: 5, b: 5, c: 3, d: 1 }, {}, ["a", "b"]],
    ["a tie for third", { a: 5, b: 4, c: 3, d: 3, e: 3 }, {}, ["c", "d", "e"]],
    ["a tie below third", { a: 5, b: 4, c: 3, d: 2, e: 2 }, {}, undefined],
    ["a tie resolved by tiebreak points", { a: 5, b: 5, c: 3 }, { a: 1 }, undefined],
  ])("handles %s", (_, points, tb, expected) => {
    expect(tiedGroup(Object.keys(points), points, tb)).toEqual(expected);
  });
});

describe("tiebreakWinner", () => {
  it.each([
    [{ x: "ola", y: "ola", z: "kari" }, "ola"],
    [{ x: "ola", y: "kari" }, undefined],
  ])("picks the single most-voted speaker for %o", (votes, expected) => {
    expect(tiebreakWinner(revealed("ola", votes, true))).toBe(expected);
  });
});
