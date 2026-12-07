import { describe, expect, it } from "vitest";
import { buildRound, buildTiebreak, pickMystery, places, publicTurn, scoreboard, tiebreakWinner, tiedGroup } from "./game";
import type { Friend, FriendData, Player, Turn } from "./types";

const player = (id: string, name: string): Player => ({ id, name, profileUrl: `https://www.facebook.com/${id}` });
const friend = (id: string, name: string): Friend => ({ id, name });
const data = (friends: Friend[], family: Friend[] = []): FriendData => ({ friends, family });

const ola = player("ola", "Ola Nordmann");
const kari = player("kari", "Kari Hansen");
const per = player("per", "Per Berg");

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

  it("prefers people with a photo, because players see only the photo", () => {
    const all = { ola: data([friend("blank", "Tor Lund"), { ...friend("pictured", "Liv Aas"), photoUrl: "https://cdn/liv.jpg" }]) };
    expect(pickMystery("ola", ["kari"], [ola, kari], all, new Set(), () => 0)?.id).toBe("pictured");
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
    const turns = buildRound([ola, kari, per], { ola: data(many("o")), per: data(many("p")) }, [], 1);
    expect(turns.map((t) => t.ownerId)).not.toContain("kari");
  });

  it("skips people used in an earlier game", () => {
    const exclude = many("ola")
      .slice(0, 19)
      .map((f) => f.id);
    const turns = Array.from({ length: 10 }, () => buildRound(players.slice(0, 3), all, [], 1, Math.random, exclude)).flat();
    expect(new Set(turns.filter((t) => t.ownerId === "ola").map((t) => t.mystery.id))).toEqual(new Set(["ola19"]));
  });

  it("needs at least three players, because players on stage cannot vote", () => {
    expect(() => buildRound([ola, kari], all, [], 1)).toThrow();
  });

  it("fails when no pair has a valid mystery person", () => {
    expect(() => buildRound([ola, kari, per], {}, [], 1)).toThrow();
  });
});

describe("buildTiebreak", () => {
  it("puts two of the tied players on stage, so the others can vote", () => {
    const players = [ola, kari, per, player("liv", "Liv Aas")];
    const all = Object.fromEntries(players.map((p) => [p.id, data(many(p.id))]));
    const group = ["ola", "kari", "per"];
    const turn = buildTiebreak(group, players, all, [], 1);
    expect(turn.speakers).toHaveLength(2);
    expect(turn.speakers.every((id) => group.includes(id))).toBe(true);
    expect(turn.speakers).toContain(turn.ownerId);
  });
});

const revealed = (ownerId: string, votes: Record<string, string>, tiebreak = false): Turn => ({
  id: crypto.randomUUID(),
  round: 1,
  tiebreak,
  speakers: ["ola", "kari"],
  ownerId,
  mystery: friend("x", "X"),
  status: "revealed",
  manualVotes: {},
  votes,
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
    ["a three-way tie for first", { a: 5, b: 5, c: 5, d: 1 }, {}, ["a", "b", "c"]],
    ["a tie below first", { a: 5, b: 4, c: 4 }, {}, undefined],
    ["a tie resolved by a tiebreak loss", { a: 5, b: 5, c: 3 }, { b: -1 }, undefined],
    ["a tied player who lost a tiebreak", { a: 5, b: 5, c: 5 }, { b: -1 }, ["a", "c"]],
  ])("handles %s", (_, points, tb, expected) => {
    expect(tiedGroup(Object.keys(points), points, tb)).toEqual(expected);
  });
});

describe("places", () => {
  it("shares a place on equal points, and splits it after a tiebreak", () => {
    const points = { a: 5, b: 5, c: 5, d: 1 };
    expect(places(["a", "b", "c", "d"], points, {})).toEqual({ a: 1, b: 1, c: 1, d: 4 });
    expect(places(["a", "b", "c", "d"], points, { b: -2, c: -1 })).toEqual({ a: 1, c: 2, b: 3, d: 4 });
  });
});

describe("publicTurn", () => {
  const turn = (status: Turn["status"]): Turn => ({
    ...revealed("ola", {}),
    status,
    mystery: { id: "secret-id", name: "Secret Name", photoUrl: "https://cdn/secret.jpg" },
  });
  const secrets = ["secret-id", "Secret Name", "https://cdn/secret.jpg", "ownerId"];

  it.each([
    ["intro", []],
    ["stage", ["https://cdn/secret.jpg"]],
    ["voting", ["https://cdn/secret.jpg"]],
    ["revealed", secrets],
  ] as const)("shows only the allowed mystery data in the %s step", (status, shown) => {
    const json = JSON.stringify(publicTurn(turn(status)));
    expect(secrets.filter((s) => json.includes(s))).toEqual(shown);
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
