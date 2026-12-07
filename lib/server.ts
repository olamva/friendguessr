import { NextResponse } from "next/server";
import { places, publicTurn, rank, scoreboard, tiedGroup } from "./game";
import { store } from "./store";
import type { Friend, FriendData, ImportStatus, Player, Room, RoomView } from "./types";

export const keys = {
  room: (code: string) => `room:${code}`,
  me: (code: string) => `room:${code}:me`,
  friends: (code: string, id: string) => `room:${code}:friends:${id}`,
  imports: (code: string) => `room:${code}:imports`,
  scraper: (code: string) => `room:${code}:scraper`,
  photos: (code: string) => `room:${code}:photos`,
  votes: (code: string, turnId: string) => `room:${code}:votes:${turnId}`,
  joins: (code: string) => `room:${code}:joins`,
};

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export const loadRoom = async (code: string) => {
  const raw = await store.get(keys.room(code.toUpperCase()));
  if (!raw) return undefined;
  const room = JSON.parse(raw) as Room;
  const joined = Object.entries(await store.hgetall(keys.joins(room.code)))
    .map(([id, value]) => ({ id, ...(JSON.parse(value) as Omit<Player, "id"> & { at: number }) }))
    .filter((p) => !room.players.some((q) => q.id === p.id))
    .sort((a, b) => a.at - b.at);
  room.players.push(...joined.map(({ at, ...player }) => player));
  return room;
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
  const [imports, votes, beat, me, photos] = await Promise.all([
    store.hgetall(keys.imports(room.code)),
    currentVotes(room),
    store.get(keys.scraper(room.code)),
    store.get(keys.me(room.code)),
    store.hgetall(keys.photos(room.code)),
  ]);
  const scraper = beat ? (JSON.parse(beat) as { at: number; current?: string }) : undefined;
  const scraperRunning = !!scraper && Date.now() - scraper.at < 15_000;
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
      importStatus: (imports[p.id] as ImportStatus) ?? (scraperRunning && scraper?.current === p.id ? "importing" : "pending"),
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
