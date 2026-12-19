import { afterEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteImportedFriendListRoute } from "../app/api/admin/friends/[id]/route";
import { POST as adminPost } from "../app/api/rooms/[code]/admin/route";
import { HEAD as importHead } from "../app/api/rooms/[code]/import/route";
import { claim, deleteRoom, keys, loadRoom, masterAuthError, masterOverview, saveRoom, view } from "./server";
import { store } from "./store";
import type { Room, RoomView } from "./types";

const makeRoom = (code: string, overrides: Partial<Room> = {}): Room => ({
  code,
  adminKey: `key-${code}`,
  phase: "lobby",
  players: [],
  turns: [],
  current: 0,
  tiebreakPoints: {},
  ...overrides,
});

const created: string[] = [];
const track = async (room: Room) => {
  created.push(room.code);
  await saveRoom(room);
};

const env = process.env as Record<string, string | undefined>;
const origMasterKey = env.MASTER_ADMIN_KEY;
const origNodeEnv = env.NODE_ENV;

afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  for (const code of created.splice(0)) await store.delPrefix(keys.room(code));
  await store.delPrefix("friends");
  (globalThis as { roomHosts?: Map<string, number> }).roomHosts?.clear();
  (globalThis as { roomScrapers?: Map<string, Set<{ current?: string; at: number }>> }).roomScrapers?.clear();
  if (origMasterKey === undefined) delete env.MASTER_ADMIN_KEY;
  else env.MASTER_ADMIN_KEY = origMasterKey;
  if (origNodeEnv === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = origNodeEnv;
});

describe("masterAuthError", () => {
  it("allows open access in dev when MASTER_ADMIN_KEY is unset, and blocks in production", () => {
    delete env.MASTER_ADMIN_KEY;
    env.NODE_ENV = "development";
    expect(masterAuthError(new Request("http://localhost/api/admin"))).toBeUndefined();

    env.NODE_ENV = "production";
    expect(masterAuthError(new Request("http://localhost/api/admin"))?.status).toBe(503);
  });

  it("requires a matching x-admin-key header when MASTER_ADMIN_KEY is set", () => {
    env.MASTER_ADMIN_KEY = "super-secret";
    expect(masterAuthError(new Request("http://localhost/api/admin"))?.status).toBe(403);
    expect(masterAuthError(new Request("http://localhost/api/admin", { headers: { "x-admin-key": "wrong" } }))?.status).toBe(403);
    expect(masterAuthError(new Request("http://localhost/api/admin", { headers: { "x-admin-key": "super-secret" } }))).toBeUndefined();
  });
});

describe("scraper authentication", () => {
  it("checks the room key without scanning imported friend lists", async () => {
    await track(makeRoom("AUTH"));
    const scan = vi.spyOn(store, "scan");
    const head = async (key: string) =>
      (
        await importHead(new Request("http://localhost/api/rooms/AUTH/import", { method: "HEAD", headers: { "x-admin-key": key } }), {
          params: Promise.resolve({ code: "AUTH" }),
        })
      ).status;

    expect(await head("key-AUTH")).toBe(204);
    expect(await head("wrong")).toBe(403);
    expect(scan).not.toHaveBeenCalled();
  });
});

describe("masterOverview and deleteRoom", () => {
  it("deletes one imported friend list and preserves other stored data", async () => {
    env.MASTER_ADMIN_KEY = "master-key";
    await track(makeRoom("KEEP"));
    await store.set(keys.me(), JSON.stringify([{ id: "host", name: "Host" }]));
    await store.set(keys.friends("ola"), JSON.stringify({ name: "Ola", friends: [], family: [] }));
    await store.set(keys.friends("kari"), JSON.stringify({ name: "Kari", friends: [], family: [] }));

    const denied = await deleteImportedFriendListRoute(new Request("http://localhost/api/admin/friends/ola", { method: "DELETE" }), {
      params: Promise.resolve({ id: "ola" }),
    });
    expect(denied.status).toBe(403);

    const response = await deleteImportedFriendListRoute(
      new Request("http://localhost/api/admin/friends/ola", { method: "DELETE", headers: { "x-admin-key": "master-key" } }),
      { params: Promise.resolve({ id: "ola" }) },
    );

    expect(response.status).toBe(200);
    expect(await store.get(keys.friends("ola"))).toBeNull();
    expect(await store.get(keys.friends("kari"))).not.toBeNull();
    expect(await store.get(keys.me())).not.toBeNull();
    expect(await loadRoom("KEEP")).toBeDefined();
  });

  it("hides idle lobbies and returns non-idle games ordered by phase", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    const hosts = ((globalThis as { roomHosts?: Map<string, number> }).roomHosts ??= new Map());
    const scrapers = ((globalThis as { roomScrapers?: Map<string, Set<{ current?: string; at: number }>> }).roomScrapers ??= new Map());

    await track(makeRoom("IDLE"));
    await track(makeRoom("HOST"));
    hosts.set("HOST", 1);

    vi.advanceTimersByTime(1000);
    await track(makeRoom("SCRP"));
    scrapers.set("SCRP", new Set([{ at: Date.now() }]));

    await track(
      makeRoom("PLAY", {
        phase: "playing",
        players: [{ id: "ola", name: "Ola Nordmann", profileUrl: "https://fb/ola" }],
        turns: [
          {
            id: "t1",
            tiebreak: false,
            speakers: ["ola", "kari"],
            ownerId: "ola",
            mystery: { id: "m1", name: "Per" },
            status: "voting",
            manualVotes: {},
            votes: {},
          },
        ],
      }),
    );

    await track(makeRoom("DONE", { phase: "finished" }));

    const overview = await masterOverview();
    expect(overview.games.map((g) => g.code)).toEqual(["PLAY", "SCRP", "HOST", "DONE"]);
    expect(overview.games[0]).toMatchObject({
      code: "PLAY",
      phase: "playing",
      turnStatus: "voting",
      turnNumber: 1,
      adminKey: "key-PLAY",
    });
    expect(overview.games[1]).toMatchObject({ code: "SCRP", scraperRunning: true });
    expect(overview.games[2]).toMatchObject({ code: "HOST", hostOnline: true });
  });

  it("lists imported friend lists with scraped names and reuses them across rooms", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    await track(
      makeRoom("R1", {
        players: [
          { id: "ola", name: "Test ola", profileUrl: "https://fb/ola" },
          { id: "kari", name: "Kari Hansen", profileUrl: "https://fb/kari" },
        ],
      }),
    );
    await store.set(keys.me(), JSON.stringify([{ id: "ola", name: "Ola Nordmann", photoUrl: "https://cdn/ola.jpg" }]));
    await store.set(
      keys.friends("ola"),
      JSON.stringify({
        name: "Test ola",
        friends: [
          { id: "f1", name: "A" },
          { id: "f2", name: "B" },
        ],
        family: [{ id: "fam1", name: "Mor" }],
      }),
    );
    await store.hset(keys.imports("R1"), "ola", "imported");
    await store.hset(keys.imports("R1"), "kari", "hidden");

    const room2 = makeRoom("R2", {
      players: [{ id: "ola", name: "Ola Nordmann", profileUrl: "https://fb/ola" }],
    });
    await track(room2);

    const overview = await masterOverview();
    expect(overview.importedPlayers).toHaveLength(1);
    expect(overview.importedPlayers[0]).toMatchObject({
      id: "ola",
      name: "Ola Nordmann",
      photoUrl: "https://cdn/ola.jpg",
      friendCount: 2,
      familyCount: 1,
    });
    expect((await view(room2)).players[0].importStatus).toBe("imported");
  });

  it("links players who are friends in either list and counts their mutual friends", async () => {
    const list = (...ids: string[]) => JSON.stringify({ friends: ids.map((id) => ({ id, name: id })), family: [] });
    await store.set(keys.friends("ola"), list("kari", "per", "stranger"));
    await store.set(keys.friends("kari"), list("stranger"));
    await store.set(keys.friends("per"), list("kari"));
    await store.set(keys.friends("lise"), list("stranger"));

    const { friendships } = await masterOverview();
    expect(friendships.map((pair) => pair.join("-")).sort()).toEqual(["kari-ola-2", "kari-per-1", "ola-per-1"]);
  });

  it("lists the friends that each pair of players share, rarest first", async () => {
    const list = (...friends: string[][]) => JSON.stringify({ friends: friends.map(([id, name]) => ({ id, name })), family: [] });
    await store.set(keys.friends("ola"), list(["kari", "Kari"], ["s2", "Åse"], ["s1", "Bo"], ["s3", "Ali"]));
    await store.set(keys.friends("kari"), list(["s1", "Bo"], ["s3", "Ali"]));
    await store.set(keys.friends("per"), list(["kari", "Kari"], ["s2", "Åse"], ["s3", "Ali"]));
    await store.set(keys.friends("lise"), list());

    const { shared } = await masterOverview();
    expect(
      Object.fromEntries(shared.map(([a, b, total, friends]) => [`${a}-${b}`, [total, friends.map((f) => `${f.name}:${f.reach}`)]])),
    ).toEqual({
      "kari-ola": [2, ["Bo:2", "Ali:3"]],
      "kari-per": [1, ["Ali:3"]],
      "ola-per": [3, ["Kari:2", "Åse:2", "Ali:3"]],
    });
  });

  it("marks players who are not friends as mutuals only when they share a friend outside the graph", async () => {
    const list = (...ids: string[]) => JSON.stringify({ friends: ids.map((id) => ({ id, name: id })), family: [] });
    await store.set(keys.friends("ola"), list("kari", "stranger"));
    await store.set(keys.friends("kari"), list());
    await store.set(keys.friends("per"), list("kari"));
    await store.set(keys.friends("lise"), list("stranger"));

    const { mutuals } = await masterOverview();
    expect(mutuals.map((pair) => pair.join("-")).sort()).toEqual(["lise-ola"]);
  });

  it("deletes a room without deleting imported friend lists or other rooms", async () => {
    await track(makeRoom("DEL1", { players: [{ id: "ola", name: "Ola", profileUrl: "https://fb/ola" }] }));
    await store.set(keys.friends("ola"), JSON.stringify({ name: "Ola", friends: [{ id: "f1", name: "A" }], family: [] }));
    await store.hset(keys.imports("DEL1"), "ola", "imported");

    await track(makeRoom("KEEP", { players: [{ id: "per", name: "Per", profileUrl: "https://fb/per" }] }));
    await store.set(keys.friends("per"), JSON.stringify({ name: "Per", friends: [{ id: "f2", name: "B" }], family: [] }));

    expect(await deleteRoom("NOPE")).toBe(false);
    expect(await deleteRoom("del1")).toBe(true);

    const overview = await masterOverview();
    expect(overview.games.map((g) => g.code)).toEqual(["KEEP"]);
    expect(overview.importedPlayers.map((p) => p.id).sort()).toEqual(["ola", "per"]);
  });
});

const join = (code: string, id: string, at: number) =>
  store.hsetnx(keys.joins(code), id, JSON.stringify({ name: id, profileUrl: `https://www.facebook.com/${id}`, at }));

const withHost = (code: string) => makeRoom(code, { players: [{ id: "ola", name: "Ola", profileUrl: "https://www.facebook.com/ola" }] });

describe("loadRoom", () => {
  it("keeps a phone join that arrives while the admin saves the room", async () => {
    await track(withHost("JOIN"));
    const admin = await loadRoom("JOIN");
    await join("JOIN", "kari", 2);
    await join("JOIN", "per", 1);
    await saveRoom({ ...admin!, phase: "leaderboard" });
    const loaded = await loadRoom("join");
    expect(loaded?.phase).toBe("leaderboard");
    expect(loaded?.players.map((p) => p.id)).toEqual(["ola", "per", "kari"]);
  });

  it("does not list a player twice when the admin room already has the joined player", async () => {
    await track(withHost("TWIN"));
    await join("TWIN", "kari", 1);
    await saveRoom((await loadRoom("TWIN"))!);
    expect((await loadRoom("TWIN"))?.players.map((p) => p.id)).toEqual(["ola", "kari"]);
  });
});

describe("view", () => {
  it("reports scraper presence and importing status from active WebSocket scraper sessions", async () => {
    const scrapers = ((globalThis as { roomScrapers?: Map<string, Set<{ current?: string; at: number }>> }).roomScrapers ??= new Map());
    const room = makeRoom("WS", {
      players: [
        { id: "ola", name: "Ola", profileUrl: "https://fb/ola" },
        { id: "kari", name: "Kari", profileUrl: "https://fb/kari" },
      ],
    });
    await track(room);

    expect(await view(room)).toMatchObject({
      scraperRunning: false,
      players: [
        { id: "ola", importStatus: "pending" },
        { id: "kari", importStatus: "pending" },
      ],
    });

    scrapers.set("WS", new Set([{ current: "ola", at: Date.now() }]));
    expect(await view(room)).toMatchObject({
      scraperRunning: true,
      players: [
        { id: "ola", importStatus: "importing" },
        { id: "kari", importStatus: "pending" },
      ],
    });

    scrapers.get("WS")!.values().next().value!.current = "kari";
    expect(await view(room)).toMatchObject({
      scraperRunning: true,
      players: [
        { id: "ola", importStatus: "pending" },
        { id: "kari", importStatus: "importing" },
      ],
    });
  });
});

describe("store.hsetnx", () => {
  it("keeps the first vote, so a voter cannot change it", async () => {
    expect(await store.hsetnx("votes", "kari", "ola")).toBe(true);
    expect(await store.hsetnx("votes", "kari", "per")).toBe(false);
    expect(await store.hgetall("votes")).toEqual({ kari: "ola" });
  });
});

describe("claim", () => {
  it("lets only the first phone pick a name, and lets that phone pick it again", async () => {
    await track(withHost("CLAM"));
    expect(await claim("CLAM", "ola", "phone-a")).toBe(true);
    expect(await claim("CLAM", "ola", "phone-b")).toBe(false);
    expect(await claim("CLAM", "ola", "phone-a")).toBe(true);
    expect((await view((await loadRoom("CLAM"))!)).claimed).toEqual(["ola"]);
  });

  it("moves a name to a new phone on takeover, but not to a phone with another name", async () => {
    await track(withHost("MOVE"));
    expect(await claim("MOVE", "ola", "phone-a")).toBe(true);
    expect(await claim("MOVE", "kari", "phone-c")).toBe(true);
    expect(await claim("MOVE", "ola", "phone-c", true)).toBe(false);
    expect(await claim("MOVE", "ola", "phone-b", true)).toBe(true);
    expect(await claim("MOVE", "ola", "phone-a")).toBe(false);
    expect(await claim("MOVE", "ola", "phone-b")).toBe(true);
  });

  it("lists a claimed player as online only while the claiming phone is connected", async () => {
    await track(withHost("LIVE"));
    await claim("LIVE", "ola", "phone-a");
    await claim("LIVE", "kari", "phone-b");
    const devices = ((globalThis as { roomDevices?: Map<string, Map<string, number>> }).roomDevices ??= new Map());
    devices.set("LIVE", new Map([["phone-a", 1]]));
    expect((await view((await loadRoom("LIVE"))!)).online).toEqual(["ola"]);
    devices.delete("LIVE");
  });

  it("keeps a phone on its first player", async () => {
    await track(withHost("LOCK"));
    expect(await claim("LOCK", "ola", "phone-a")).toBe(true);
    expect(await claim("LOCK", "kari", "phone-a")).toBe(false);
    expect((await view((await loadRoom("LOCK"))!)).claimed).toEqual(["ola"]);
  });
});

const postAdmin = (code: string, adminKey: string, body: Record<string, unknown>) =>
  adminPost(
    new Request(`http://localhost/api/rooms/${code}/admin`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": adminKey },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ code }) },
  );

describe("admin addPlayer", () => {
  it("keeps every player when adds arrive at the same time", async () => {
    const room = makeRoom("SPAM");
    await track(room);
    const ids = ["ola", "kari", "per", "nils", "anne"];
    await Promise.all(
      ids.map((id) => postAdmin("SPAM", room.adminKey, { action: "addPlayer", name: id, profileUrl: `https://www.facebook.com/${id}` })),
    );
    expect((await loadRoom("SPAM"))?.players.map((p) => p.id).sort()).toEqual([...ids].sort());
  });
});

describe("admin newRoom", () => {
  it("ends the finished room without wiping it and opens a new room with a new code", async () => {
    const oldRoom = makeRoom("DONE", {
      phase: "finished",
      players: [
        { id: "ola", name: "Ola", profileUrl: "https://www.facebook.com/ola" },
        { id: "kari", name: "Kari", profileUrl: "https://www.facebook.com/kari" },
      ],
      turns: [
        {
          id: "t1",
          tiebreak: false,
          speakers: ["ola", "kari"],
          ownerId: "ola",
          mystery: { id: "m1", name: "Per" },
          status: "revealed",
          manualVotes: {},
          votes: { per: "ola" },
        },
      ],
    });
    await track(oldRoom);
    await claim("DONE", "ola", "phone-a");

    const res = await postAdmin("DONE", oldRoom.adminKey, { action: "newRoom" });
    expect(res.status).toBe(200);
    const oldView = (await res.json()) as RoomView;
    const nextCode = oldView.nextCode;
    expect(nextCode).toMatch(/^[A-Z]{4}$/);
    expect(nextCode).not.toBe("DONE");
    created.push(nextCode!);

    expect(oldView.phase).toBe("finished");
    expect(oldView.players.map((p) => p.id)).toEqual(["ola", "kari"]);
    expect(oldView.claimed).toEqual(["ola"]);
    expect((await loadRoom("DONE"))?.turns).toHaveLength(1);

    const nextRoom = await loadRoom(nextCode!);
    expect(nextRoom).toMatchObject({
      code: nextCode,
      adminKey: oldRoom.adminKey,
      phase: "lobby",
      players: [],
      turns: [],
    });

    const repeat = await postAdmin("DONE", oldRoom.adminKey, { action: "newRoom" });
    expect(repeat.status).toBe(200);
    expect(((await repeat.json()) as RoomView).nextCode).toBe(nextCode);

    const restart = await postAdmin("DONE", oldRoom.adminKey, { action: "newGame" });
    expect(restart.status).toBe(400);
  });

  it("keeps each round and the total when the same players play again", async () => {
    const turn = (votes: Record<string, string>) => ({
      id: crypto.randomUUID(),
      tiebreak: false,
      speakers: ["ola", "kari"],
      ownerId: "ola",
      mystery: { id: crypto.randomUUID(), name: "Mystery" },
      status: "revealed" as const,
      manualVotes: {},
      votes,
    });
    await track(
      makeRoom("AGIN", {
        phase: "finished",
        players: ["ola", "kari", "per"].map((id) => ({ id, name: id, profileUrl: `https://fb/${id}` })),
        turns: [turn({ per: "ola" })],
      }),
    );
    await postAdmin("AGIN", "key-AGIN", { action: "newGame" });
    const room = (await loadRoom("AGIN"))!;
    room.turns = [turn({ per: "ola" }), turn({ per: "ola" })];
    room.phase = "finished";
    await saveRoom(room);

    const result = await view(room);
    expect(result.rounds).toEqual([{ ola: 1, per: 1 }]);
    expect(result.points).toEqual({ ola: 1, per: 2 });
    expect(result.total).toEqual({
      points: { ola: 2, kari: 0, per: 3 },
      ranking: ["per", "ola", "kari"],
      places: { ola: 2, kari: 3, per: 1 },
    });
  });

  it("rejects newRoom before the game is finished", async () => {
    await track(makeRoom("OPEN", { phase: "playing" }));
    const res = await postAdmin("OPEN", "key-OPEN", { action: "newRoom" });
    expect(res.status).toBe(400);
    expect((await loadRoom("OPEN"))?.nextCode).toBeUndefined();
  });
});
