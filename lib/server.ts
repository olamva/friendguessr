import { execFile } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { places, publicTurn, rank, scoreboard, tiedGroup } from "./game";
import { store } from "./store";
import type {
  Friend,
  FriendData,
  ImportStatus,
  MasterGame,
  MasterImportedPlayer,
  MasterOverview,
  Phase,
  Player,
  Room,
  RoomView,
} from "./types";

export const keys = {
  room: (code: string) => `room:${code}`,
  me: (code: string) => `room:${code}:me`,
  friends: (code: string, id: string) => `room:${code}:friends:${id}`,
  imports: (code: string) => `room:${code}:imports`,
  scraper: (code: string) => `room:${code}:scraper`,
  photos: (code: string) => `room:${code}:photos`,
  votes: (code: string, turnId: string) => `room:${code}:votes:${turnId}`,
  joins: (code: string) => `room:${code}:joins`,
  mac: "scraper:mac",
};

export const wakeMac = () =>
  process.env.MAC_SSH &&
  void execFile("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=5", process.env.MAC_SSH], (error) =>
    store.set(keys.mac, error ? "down" : "up"),
  );

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

const withJoins = async (room: Room) => {
  const joined = Object.entries(await store.hgetall(keys.joins(room.code)))
    .map(([id, value]) => ({ id, ...(JSON.parse(value) as Omit<Player, "id"> & { at: number }) }))
    .filter((p) => !room.players.some((q) => q.id === p.id))
    .sort((a, b) => a.at - b.at);
  room.players.push(...joined.map(({ at, ...player }) => player));
  return room;
};

export const loadRoom = async (code: string) => {
  const raw = await store.get(keys.room(code.toUpperCase()));
  return raw ? withJoins(JSON.parse(raw) as Room) : undefined;
};

export const saveRoom = (room: Room) => store.set(keys.room(room.code), JSON.stringify(room));

export const adminRoom = async (req: Request, code: string) => {
  const room = await loadRoom(code);
  return room && req.headers.get("x-admin-key") === room.adminKey ? room : undefined;
};

export const loadData = async (room: Room): Promise<Record<string, FriendData | undefined>> =>
  Object.fromEntries(
    await Promise.all(
      room.players.map(async (p) => {
        const raw = await store.get(keys.friends(room.code, p.id));
        return [p.id, raw ? (JSON.parse(raw) as FriendData) : undefined];
      }),
    ),
  );

export const fillPhotos = async (room: Room) => {
  if (room.players.every((p) => p.photoUrl)) return;
  const mine = JSON.parse((await store.get(keys.me(room.code))) ?? "[]") as Friend[];
  const theirs = Object.values(await loadData(room)).flatMap((data) => data?.friends ?? []);
  const photos = new Map([...theirs, ...mine].filter((f) => f.photoUrl).map((f) => [f.id, f.photoUrl]));
  for (const player of room.players) player.photoUrl ??= photos.get(player.id);
};

export const sharePhotos = async (room: Room) => {
  await fillPhotos(room);
  await Promise.all(room.players.flatMap((p) => (p.photoUrl ? [store.hset(keys.photos(room.code), p.id, p.photoUrl)] : [])));
};

export const currentVotes = async (room: Room) => {
  const turn = room.turns[room.current];
  if (!turn) return {};
  const phone = await store.hgetall(keys.votes(room.code, turn.id));
  return Object.fromEntries(
    Object.entries({ ...phone, ...turn.manualVotes }).filter(
      ([voter, choice]) => !turn.speakers.includes(voter) && turn.speakers.includes(choice),
    ),
  );
};

export const view = async (room: Room): Promise<RoomView> => {
  const [imports, votes, beat, me, photos, mac] = await Promise.all([
    store.hgetall(keys.imports(room.code)),
    currentVotes(room),
    store.get(keys.scraper(room.code)),
    store.get(keys.me(room.code)),
    store.hgetall(keys.photos(room.code)),
    store.get(keys.mac),
  ]);
  const scraper = beat ? (JSON.parse(beat) as { at: number; current?: string }) : undefined;
  const beating = !!scraper && Date.now() - scraper.at < 15_000;
  const scraperRunning = beating || (!!process.env.MAC_SSH && mac === "up");
  const turn = room.turns[room.current];
  const roundTurns = room.turns.filter((t) => t.round === turn?.round && !t.tiebreak);
  const points = scoreboard(room.turns);
  const ids = room.players.map((p) => p.id);
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    players: room.players.map((p) => ({
      ...p,
      photoUrl: p.photoUrl ?? photos[p.id],
      importStatus: (imports[p.id] as ImportStatus) ?? (beating && scraper?.current === p.id ? "importing" : "pending"),
    })),
    scraperRunning,
    friendsVersion: me?.length ?? 0,
    hostOnline: !!(globalThis as { roomHosts?: Map<string, number> }).roomHosts?.get(room.code),
    turn: turn && publicTurn(turn),
    turnNumber: turn && !turn.tiebreak ? roundTurns.indexOf(turn) + 1 : 0,
    turnsInRound: roundTurns.length,
    voted: Object.keys(votes),
    points,
    ranking: rank(ids, points, room.tiebreakPoints),
    places: places(ids, points, room.tiebreakPoints),
    tiedGroup: tiedGroup(ids, points, room.tiebreakPoints),
  };
};

const PHASE_ORDER: Record<Phase, number> = { playing: 0, leaderboard: 1, lobby: 2, finished: 3 };

const masterKey = () => process.env.MASTER_ADMIN_KEY?.trim() || undefined;

export const masterAuthError = (req: Request) => {
  const configured = masterKey();
  if (!configured) return process.env.NODE_ENV === "production" ? fail("MASTER_ADMIN_KEY er ikke satt på serveren.", 503) : undefined;
  const provided = req.headers.get("x-admin-key") ?? "";
  const a = Buffer.from(configured);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b) ? undefined : fail("Feil hovedadminnøkkel.", 403);
};

export const deleteRoom = async (code: string) => {
  const normalized = code.toUpperCase();
  if (!(await loadRoom(normalized))) return false;
  await store.delPrefix(keys.room(normalized));
  return true;
};

export const masterOverview = async (): Promise<MasterOverview> => {
  const entries = await store.scan("room:");
  const roomEntries: { code: string; room: Room; updatedAt: number }[] = [];
  const friendEntries: { code: string; playerId: string; data: FriendData; updatedAt: number }[] = [];
  const meByRoom = new Map<string, Friend[]>();
  const scraperByRoom = new Map<string, { at: number; current?: string }>();

  for (const entry of entries) {
    const roomMatch = entry.key.match(/^room:([A-Z0-9]+)$/);
    if (roomMatch) {
      roomEntries.push({
        code: roomMatch[1],
        room: JSON.parse(entry.value) as Room,
        updatedAt: entry.updatedAt,
      });
      continue;
    }
    const friendMatch = entry.key.match(/^room:([A-Z0-9]+):friends:(.+)$/);
    if (friendMatch) {
      friendEntries.push({
        code: friendMatch[1],
        playerId: friendMatch[2],
        data: JSON.parse(entry.value) as FriendData,
        updatedAt: entry.updatedAt,
      });
      continue;
    }
    const meMatch = entry.key.match(/^room:([A-Z0-9]+):me$/);
    if (meMatch) {
      meByRoom.set(meMatch[1], JSON.parse(entry.value) as Friend[]);
      continue;
    }
    const scraperMatch = entry.key.match(/^room:([A-Z0-9]+):scraper$/);
    if (scraperMatch) scraperByRoom.set(scraperMatch[1], JSON.parse(entry.value) as { at: number; current?: string });
  }

  await Promise.all(roomEntries.map((r) => withJoins(r.room)));
  const codes = [...new Set([...roomEntries.map((r) => r.code), ...friendEntries.map((f) => f.code)])];
  const hashes = new Map(
    await Promise.all(
      codes.map(
        async (code) =>
          [code, { imports: await store.hgetall(keys.imports(code)), photos: await store.hgetall(keys.photos(code)) }] as const,
      ),
    ),
  );

  const people = new Map<string, { name?: string; photoUrl?: string }>();
  const recordPerson = (id: string, name?: string, photoUrl?: string, preferName = false) => {
    const current = people.get(id);
    people.set(id, {
      name: preferName ? (name ?? current?.name) : (current?.name ?? name),
      photoUrl: current?.photoUrl ?? photoUrl,
    });
  };
  for (const list of meByRoom.values()) for (const f of list) recordPerson(f.id, f.name, f.photoUrl);
  for (const { code, room } of roomEntries) {
    const photos = hashes.get(code)?.photos ?? {};
    for (const p of room.players) recordPerson(p.id, p.name, p.photoUrl ?? photos[p.id], true);
  }
  for (const { photos } of hashes.values()) {
    for (const [id, photoUrl] of Object.entries(photos)) recordPerson(id, undefined, photoUrl);
  }

  const now = Date.now();
  const hosts = (globalThis as { roomHosts?: Map<string, number> }).roomHosts;
  const games: MasterGame[] = [];

  for (const { code, room, updatedAt } of roomEntries) {
    const { imports = {} } = hashes.get(code) ?? {};
    const scraper = scraperByRoom.get(code);
    const scraperRunning = !!scraper && now - scraper.at < 15_000;
    const hostOnline = !!hosts?.get(code);
    const nonIdle = room.phase !== "lobby" || room.players.length > 0 || hostOnline || scraperRunning;
    if (!nonIdle) continue;
    const turn = room.turns[room.current];
    const roundTurns = room.turns.filter((t) => t.round === turn?.round && !t.tiebreak);
    const latestFriendUpdate = Math.max(0, ...friendEntries.filter((f) => f.code === code).map((f) => f.updatedAt));
    games.push({
      code,
      adminKey: room.adminKey,
      phase: room.phase,
      round: room.round,
      turnStatus: turn?.status,
      tiebreak: turn?.tiebreak,
      turnNumber: turn && !turn.tiebreak ? roundTurns.indexOf(turn) + 1 : 0,
      turnsInRound: roundTurns.length,
      playerCount: room.players.length,
      importedCount: room.players.filter((p) => imports[p.id] === "imported").length,
      hostOnline,
      scraperRunning,
      updatedAt: Math.max(updatedAt, scraper?.at ?? 0, latestFriendUpdate),
    });
  }

  games.sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] || b.updatedAt - a.updatedAt || a.code.localeCompare(b.code));

  const importedMap = new Map<string, MasterImportedPlayer>();
  for (const { code, playerId, data, updatedAt } of friendEntries) {
    const person = people.get(playerId);
    const existing = importedMap.get(playerId);
    if (!existing) {
      importedMap.set(playerId, {
        id: playerId,
        name: person?.name ?? playerId,
        photoUrl: person?.photoUrl,
        friendCount: data.friends.length,
        familyCount: data.family.length,
        rooms: [code],
        updatedAt,
      });
    } else {
      if (!existing.rooms.includes(code)) existing.rooms = [...existing.rooms, code].sort();
      if (updatedAt >= existing.updatedAt) {
        existing.friendCount = data.friends.length;
        existing.familyCount = data.family.length;
        existing.updatedAt = updatedAt;
      }
      existing.photoUrl ??= person?.photoUrl;
    }
  }

  const importedPlayers = [...importedMap.values()].sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name, "nb"));

  return { authRequired: !!masterKey(), games, importedPlayers };
};
