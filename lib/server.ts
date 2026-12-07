import { NextResponse } from "next/server";
import { rank, scoreboard, tiedGroup } from "./game";
import { store } from "./store";
import type { FriendData, ImportStatus, Room, RoomView } from "./types";

export const keys = {
  room: (code: string) => `room:${code}`,
  me: (code: string) => `room:${code}:me`,
  friends: (code: string, id: string) => `room:${code}:friends:${id}`,
  imports: (code: string) => `room:${code}:imports`,
  viewers: (code: string) => `room:${code}:viewers`,
  votes: (code: string, turnId: string) => `room:${code}:votes:${turnId}`,
};

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export const loadRoom = async (code: string) => {
  const raw = await store.get(keys.room(code.toUpperCase()));
  return raw ? (JSON.parse(raw) as Room) : undefined;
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
  const [imports, viewers, votes] = await Promise.all([
    store.hgetall(keys.imports(room.code)),
    store.hgetall(keys.viewers(room.code)),
    currentVotes(room),
  ]);
  const turn = room.turns[room.current];
  const roundTurns = room.turns.filter((t) => t.round === turn?.round && !t.tiebreak);
  const points = scoreboard(room.turns);
  const ids = room.players.map((p) => p.id);
  const { ownerId, manualVotes, ...hidden } = turn ?? ({} as never);
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    players: room.players.map((p) => ({ ...p, importStatus: (imports[p.id] as ImportStatus) ?? "pending" })),
    viewers,
    turn: turn && (turn.status === "revealed" ? { ...hidden, ownerId } : hidden),
    turnNumber: turn && !turn.tiebreak ? roundTurns.indexOf(turn) + 1 : 0,
    turnsInRound: roundTurns.length,
    voted: Object.keys(votes),
    points,
    ranking: rank(ids, points, room.tiebreakPoints),
    tiedGroup: tiedGroup(ids, points, room.tiebreakPoints),
  };
};
