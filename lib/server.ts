import { execFile } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { places, publicTurn, rank, scoreboard, tiedGroup, unplayed } from "./game";
import { hasPhoto, stalePhotos } from "./facebook";
import { dictOf } from "./i18n";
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
  me: () => "friends:me",
  friends: (id: string) => `friends:player:${id}`,
  imports: (code: string) => `room:${code}:imports`,
  photos: (code: string) => `room:${code}:photos`,
  votes: (code: string, turnId: string) => `room:${code}:votes:${turnId}`,
  joins: (code: string) => `room:${code}:joins`,
  claims: (code: string) => `room:${code}:claims`,
};

export const wakeMac = () =>
  process.env.MAC_SSH && void execFile("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=5", process.env.MAC_SSH], () => {});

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

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const SHARED_SHOWN = 8;

export const createRoom = async (adminKey = crypto.randomUUID()): Promise<Room> => {
  let code = "";
  do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
  while (await loadRoom(code));
  const room: Room = { code, adminKey, phase: "lobby", players: [], turns: [], current: 0, tiebreakPoints: {} };
  await saveRoom(room);
  wakeMac();
  return room;
};

export const adminRoom = async (req: Request, code: string) => {
  const room = await loadRoom(code);
  return room && req.headers.get("x-admin-key") === room.adminKey ? room : undefined;
};

export const loadData = async (room: Room): Promise<Record<string, FriendData | undefined>> =>
  Object.fromEntries(
    await Promise.all(
      room.players.map(async (p) => {
        const raw = await store.get(keys.friends(p.id));
        return [p.id, raw ? (JSON.parse(raw) as FriendData) : undefined];
      }),
    ),
  );

export const readyPlayers = (room: Room, imports: Record<string, string>, data: Record<string, FriendData | undefined>) =>
  room.players.filter((p) => imports[p.id] || data[p.id]);

export const fillPhotos = async (room: Room) => {
  if (room.players.every((p) => hasPhoto(p.photoUrl))) return;
  const mine = JSON.parse((await store.get(keys.me())) ?? "[]") as Friend[];
  const theirs = Object.values(await loadData(room)).flatMap((data) => data?.friends ?? []);
  const photos = new Map([...theirs, ...mine].filter((f) => hasPhoto(f.photoUrl)).map((f) => [f.id, f.photoUrl]));
  for (const player of room.players) if (!hasPhoto(player.photoUrl)) player.photoUrl = photos.get(player.id) ?? player.photoUrl;
};

export const sharePhotos = async (room: Room) => {
  await fillPhotos(room);
  await Promise.all(room.players.flatMap((p) => (p.photoUrl ? [store.hset(keys.photos(room.code), p.id, p.photoUrl)] : [])));
};

export const claim = async (code: string, id: string, device?: string, takeover = false) => {
  const claims = await store.hgetall(keys.claims(code));
  if (!device || Object.entries(claims).some(([other, owner]) => owner === device && other !== id)) return false;
  if (takeover) return (await store.hset(keys.claims(code), id, device), true);
  return (await store.hsetnx(keys.claims(code), id, device)) || claims[id] === device;
};

const turnNumber = (room: Room) => {
  const turn = room.turns[room.current];
  return turn && !turn.tiebreak ? room.turns.filter((t) => !t.tiebreak).indexOf(turn) + 1 : 0;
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

interface ScraperSession {
  current?: string;
  at: number;
}

const roomScrapers = () => (globalThis as { roomScrapers?: Map<string, Set<ScraperSession>> }).roomScrapers;

export const view = async (room: Room): Promise<RoomView> => {
  const [imports, votes, me, photos, data, claims] = await Promise.all([
    store.hgetall(keys.imports(room.code)),
    currentVotes(room),
    store.get(keys.me()),
    store.hgetall(keys.photos(room.code)),
    loadData(room),
    store.hgetall(keys.claims(room.code)),
  ]);
  const active = roomScrapers()?.get(room.code);
  const scraperRunning = !!active?.size;
  const turn = room.turns[room.current];
  const points = scoreboard(room.turns);
  const ids = room.players.map((p) => p.id);
  const rounds = room.rounds ?? [];
  const total = Object.fromEntries(
    ids.map((id) => [id, Math.round([...rounds, points].reduce((sum, round) => sum + (round[id] ?? 0), 0) * 100) / 100]),
  );
  return {
    code: room.code,
    phase: room.phase,
    players: room.players.map((p) => ({
      ...p,
      photoUrl: [p.photoUrl, photos[p.id], data[p.id]?.photoUrl].find(hasPhoto) ?? p.photoUrl,
      importStatus:
        (imports[p.id] as ImportStatus) ??
        (data[p.id] && !stalePhotos(data[p.id]!.friends)
          ? "imported"
          : active && [...active].some((s) => s.current === p.id)
            ? "importing"
            : "pending"),
    })),
    claimed: Object.keys(claims),
    online: Object.keys(claims).filter((id) =>
      (globalThis as { roomDevices?: Map<string, Map<string, number>> }).roomDevices?.get(room.code)?.has(claims[id]),
    ),
    more:
      room.current < room.turns.length - 1 ||
      unplayed(
        readyPlayers(room, imports, data).map((p) => p.id),
        room.turns,
      ).length > 0,
    scraperRunning,
    friendsVersion: me?.length ?? 0,
    hostOnline: !!(globalThis as { roomHosts?: Map<string, number> }).roomHosts?.get(room.code),
    turn: turn && publicTurn(turn),
    voted: Object.keys(votes),
    points,
    ranking: rank(ids, points, room.tiebreakPoints),
    places: places(ids, points, room.tiebreakPoints),
    rounds,
    ...(rounds.length > 0 && { total: { points: total, ranking: rank(ids, total, {}), places: places(ids, total, {}) } }),
    tiedGroup: tiedGroup(ids, points, room.tiebreakPoints),
    ...(room.nextCode && { nextCode: room.nextCode }),
  };
};

const PHASE_ORDER: Record<Phase, number> = { playing: 0, leaderboard: 1, lobby: 2, finished: 3 };

const masterKey = () => process.env.MASTER_ADMIN_KEY?.trim() || undefined;

export const masterAuthError = (req: Request) => {
  const configured = masterKey();
  if (!configured) return process.env.NODE_ENV === "production" ? fail(dictOf(req).masterKeyUnset, 503) : undefined;
  const provided = req.headers.get("x-admin-key") ?? "";
  const a = Buffer.from(configured);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b) ? undefined : fail(dictOf(req).wrongMasterKey, 403);
};

export const deleteRoom = async (code: string) => {
  const normalized = code.toUpperCase();
  if (!(await loadRoom(normalized))) return false;
  await store.delPrefix(keys.room(normalized));
  return true;
};

export const deleteImportedFriendList = (id: string) => store.hdel(keys.friends(id));

type RoomEntry = { code: string; room: Room; updatedAt: number };
type FriendEntry = { playerId: string; data: FriendData; updatedAt: number };
type RoomHashes = Map<string, { imports: Record<string, string>; photos: Record<string, string> }>;
type People = Map<string, { name?: string; photoUrl?: string }>;

const collectPeople = (me: Friend[], friendEntries: FriendEntry[], roomEntries: RoomEntry[], hashes: RoomHashes) => {
  const people: People = new Map();
  const recordPerson = (id: string, name?: string, photoUrl?: string) => {
    const current = people.get(id);
    people.set(id, {
      name: current?.name ?? name,
      photoUrl: [current?.photoUrl, photoUrl].find(hasPhoto) ?? current?.photoUrl ?? photoUrl,
    });
  };
  for (const f of me) recordPerson(f.id, f.name, f.photoUrl);
  for (const { data } of friendEntries) for (const f of data.friends) recordPerson(f.id, f.name, f.photoUrl);
  for (const { playerId, data } of friendEntries) recordPerson(playerId, data.name, data.photoUrl);
  for (const { code, room } of roomEntries) {
    const photos = hashes.get(code)?.photos ?? {};
    for (const p of room.players) recordPerson(p.id, p.name, p.photoUrl ?? photos[p.id]);
  }
  for (const { photos } of hashes.values()) {
    for (const [id, photoUrl] of Object.entries(photos)) recordPerson(id, undefined, photoUrl);
  }
  return people;
};

const masterGame = (
  { code, room, updatedAt }: RoomEntry,
  imports: Record<string, string>,
  importedIds: Set<string>,
): MasterGame | undefined => {
  const active = roomScrapers()?.get(code);
  const scraperRunning = !!active?.size;
  const hostOnline = !!(globalThis as { roomHosts?: Map<string, number> }).roomHosts?.get(code);
  if (room.phase === "lobby" && !room.players.length && !hostOnline && !scraperRunning) return undefined;
  const turn = room.turns[room.current];
  return {
    code,
    adminKey: room.adminKey,
    phase: room.phase,
    turnStatus: turn?.status,
    tiebreak: turn?.tiebreak,
    turnNumber: turnNumber(room),
    playerCount: room.players.length,
    importedCount: room.players.filter((p) => imports[p.id] === "imported" || importedIds.has(p.id)).length,
    hostOnline,
    scraperRunning,
    updatedAt: Math.max(updatedAt, ...(active ? [...active].map((s) => s.at) : [0])),
  };
};

export const masterOverview = async (): Promise<MasterOverview> => {
  const [roomScan, friendScan, meRaw] = await Promise.all([store.scan("room:"), store.scan("friends:player:"), store.get(keys.me())]);
  const roomEntries: RoomEntry[] = [];

  for (const entry of roomScan) {
    const roomMatch = entry.key.match(/^room:([A-Z0-9]+)$/);
    if (roomMatch) roomEntries.push({ code: roomMatch[1], room: JSON.parse(entry.value) as Room, updatedAt: entry.updatedAt });
  }

  await Promise.all(roomEntries.map((r) => withJoins(r.room)));
  const friendEntries: FriendEntry[] = friendScan.map((entry) => ({
    playerId: entry.key.slice("friends:player:".length),
    data: JSON.parse(entry.value) as FriendData,
    updatedAt: entry.updatedAt,
  }));
  const importedIds = new Set(friendEntries.map((f) => f.playerId));
  const me = meRaw ? (JSON.parse(meRaw) as Friend[]) : [];
  const hashes: RoomHashes = new Map(
    await Promise.all(
      roomEntries.map(
        async ({ code }) =>
          [code, { imports: await store.hgetall(keys.imports(code)), photos: await store.hgetall(keys.photos(code)) }] as const,
      ),
    ),
  );

  const people = collectPeople(me, friendEntries, roomEntries, hashes);
  const games = roomEntries
    .map((entry) => masterGame(entry, hashes.get(entry.code)?.imports ?? {}, importedIds))
    .filter((game) => game !== undefined)
    .sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] || b.updatedAt - a.updatedAt || a.code.localeCompare(b.code));

  const importedPlayers: MasterImportedPlayer[] = friendEntries
    .map(({ playerId, data, updatedAt }) => {
      const person = people.get(playerId);
      return {
        id: playerId,
        name: person?.name ?? playerId,
        photoUrl: person?.photoUrl,
        friendCount: data.friends.length,
        familyCount: data.family.length,
        updatedAt,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name, "nb"));

  const friendsOf = new Map(friendEntries.map(({ playerId, data }) => [playerId, new Set(data.friends.map((f) => f.id))]));
  for (const [id, friends] of friendsOf) for (const friend of friends) friendsOf.get(friend)?.add(id);
  const pairs = [...friendsOf.keys()].flatMap((a) => [...friendsOf.keys()].filter((b) => a < b).map((b): [string, string] => [a, b]));
  const friendships = pairs
    .filter(([a, b]) => friendsOf.get(a)!.has(b))
    .map(([a, b]): [string, string, number] => [a, b, friendsOf.get(a)!.intersection(friendsOf.get(b)!).size]);
  const mutuals = pairs.filter(
    ([a, b]) => !friendsOf.get(a)!.has(b) && [...friendsOf.get(a)!].some((id) => !friendsOf.has(id) && friendsOf.get(b)!.has(id)),
  );

  const reach = new Map<string, number>();
  for (const friends of friendsOf.values()) for (const id of friends) reach.set(id, (reach.get(id) ?? 0) + 1);
  const shared = pairs
    .map(([a, b]): MasterOverview["shared"][number] => {
      const common = [...friendsOf.get(a)!.intersection(friendsOf.get(b)!)];
      const friends = common
        .map((id) => ({ name: people.get(id)?.name ?? id, photoUrl: people.get(id)?.photoUrl, reach: reach.get(id)! }))
        .sort((x, y) => x.reach - y.reach || x.name.localeCompare(y.name, "nb"))
        .slice(0, SHARED_SHOWN);
      return [a, b, common.length, friends];
    })
    .filter(([, , total]) => total);

  return { authRequired: !!masterKey(), games, importedPlayers, friendships, mutuals, shared };
};
