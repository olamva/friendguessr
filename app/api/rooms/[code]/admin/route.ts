import { NextResponse } from "next/server";
import { profileId } from "@/lib/facebook";
import { buildRound, buildTiebreak, scoreboard, tiebreakWinner, tiedGroup } from "@/lib/game";
import { adminRoom, currentVotes, fail, fillPhotos, keys, loadData, saveRoom, view, wakeMac } from "@/lib/server";
import { store } from "@/lib/store";
import type { Room } from "@/lib/types";

interface Body {
  action: string;
  name?: string;
  profileUrl?: string;
  id?: string;
  voterId?: string;
  choice?: string | null;
  keepPlayers?: boolean;
}

const startTiebreakOrFinish = async (room: Room) => {
  const ids = room.players.map((p) => p.id);
  const group = tiedGroup(ids, scoreboard(room.turns), room.tiebreakPoints);
  if (!group) return void (room.phase = "finished");
  room.turns.push(buildTiebreak(group, room.players, await loadData(room), room.turns, room.round, undefined, room.usedMysteries));
  room.current = room.turns.length - 1;
  room.phase = "playing";
};

const actions: Record<string, (room: Room, body: Body) => Promise<void> | void> = {
  addPlayer: (room, { name, profileUrl }) => {
    if (room.phase !== "lobby" && room.phase !== "leaderboard") throw new Error("Legg til spillere mellom rundene.");
    const id = profileUrl && profileId(profileUrl);
    if (!name?.trim() || !id) throw new Error("Oppgi et navn og en gyldig Facebook-profillenke.");
    if (room.players.some((p) => p.id === id)) throw new Error("Spilleren er allerede med.");
    room.players.push({ id, name: name.trim(), profileUrl: profileUrl! });
  },
  removePlayer: async (room, { id }) => {
    if (room.phase !== "lobby") throw new Error("Fjern spillere før spillet starter.");
    room.players = room.players.filter((p) => p.id !== id);
    await store.hdel(keys.joins(room.code), id);
  },
  startRound: async (room) => {
    if (room.phase !== "lobby" && room.phase !== "leaderboard") throw new Error("Fullfør runden først.");
    const [imports, data] = await Promise.all([store.hgetall(keys.imports(room.code)), loadData(room)]);
    const pending = room.players.filter((p) => !imports[p.id] && !data[p.id]).map((p) => p.name);
    if (pending.length)
      throw new Error(`Importer vennelistene først. Kjør skraperkommandoen fra storskjermen. Ikke importert: ${pending.join(", ")}.`);
    const turns = buildRound(room.players, data, room.turns, room.round + 1, undefined, room.usedMysteries);
    room.round += 1;
    room.current = room.turns.length;
    room.turns.push(...turns);
    room.phase = "playing";
  },
  showPhoto: (room) => {
    const turn = room.turns[room.current];
    if (!turn || turn.status === "voting" || turn.status === "revealed") throw new Error("Bildet vises allerede.");
    turn.status = "voting";
  },
  setVote: (room, { voterId, choice }) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "voting" || !voterId) throw new Error("Åpne avstemningen først.");
    if (turn.speakers.includes(voterId)) throw new Error("Spillere på scenen kan ikke stemme.");
    if (choice) turn.manualVotes[voterId] = choice;
    else delete turn.manualVotes[voterId];
  },
  reveal: async (room) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "voting") throw new Error("Åpne avstemningen først.");
    turn.votes = await currentVotes(room);
    turn.status = "revealed";
  },
  next: async (room) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "revealed") throw new Error("Vis svaret først.");
    if (turn.tiebreak) {
      const winner = tiebreakWinner(turn);
      const left =
        tiedGroup(
          room.players.map((p) => p.id),
          scoreboard(room.turns),
          room.tiebreakPoints,
        )?.length ?? 2;
      for (const loser of winner ? turn.speakers.filter((id) => id !== winner) : [])
        room.tiebreakPoints[loser] = (room.tiebreakPoints[loser] ?? 0) - (left - 1);
      return startTiebreakOrFinish(room);
    }
    if (room.current < room.turns.length - 1) room.current += 1;
    else room.phase = "leaderboard";
  },
  finish: (room) => {
    if (room.phase !== "leaderboard") throw new Error("Fullfør runden først.");
    return startTiebreakOrFinish(room);
  },
  end: (room) => void (room.phase = "finished"),
  newGame: async (room, { keepPlayers }) => {
    if (room.phase !== "finished") throw new Error("Avslutt spillet først.");
    if (!keepPlayers) await store.hdel(keys.joins(room.code));
    const usedMysteries = [...(room.usedMysteries ?? []), ...room.turns.map((t) => t.mystery.id)];
    Object.assign(room, {
      phase: "lobby",
      round: 0,
      turns: [],
      current: 0,
      tiebreakPoints: {},
      usedMysteries,
      players: keepPlayers ? room.players : [],
    });
  },
};

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/admin">) => {
  const room = await adminRoom(req, (await params).code);
  if (!room) return fail("Feil romkode eller adminnøkkel", 403);
  const body = (await req.json()) as Body;
  const action = actions[body.action];
  if (!action) return fail("Ukjent handling");
  try {
    await action(room, body);
  } catch (error) {
    return fail((error as Error).message);
  }
  await fillPhotos(room);
  await saveRoom(room);
  if (body.action === "addPlayer") wakeMac();
  return NextResponse.json(await view(room));
};
