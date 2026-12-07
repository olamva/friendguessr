import { NextResponse } from "next/server";
import { profileId } from "@/lib/facebook";
import { buildRound, buildTiebreak, scoreboard, tiebreakWinner, tiedGroup } from "@/lib/game";
import { adminRoom, currentVotes, fail, fillPhotos, keys, loadData, saveRoom, view } from "@/lib/server";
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
    if (room.phase !== "lobby" && room.phase !== "leaderboard") throw new Error("Add players between rounds.");
    const id = profileUrl && profileId(profileUrl);
    if (!name?.trim() || !id) throw new Error("Give a name and a valid Facebook profile URL.");
    if (room.players.some((p) => p.id === id)) throw new Error("That player is already in the game.");
    room.players.push({ id, name: name.trim(), profileUrl: profileUrl! });
  },
  removePlayer: (room, { id }) => {
    if (room.phase !== "lobby") throw new Error("Remove players only before the game starts.");
    room.players = room.players.filter((p) => p.id !== id);
  },
  startRound: async (room) => {
    if (room.phase !== "lobby" && room.phase !== "leaderboard") throw new Error("Finish the current round first.");
    const imports = await store.hgetall(keys.imports(room.code));
    const pending = room.players.filter((p) => !imports[p.id]).map((p) => p.name);
    if (pending.length)
      throw new Error(`Import the friend lists first: run pnpm scrape players --room ${room.code}. Not imported: ${pending.join(", ")}.`);
    const turns = buildRound(room.players, await loadData(room), room.turns, room.round + 1, undefined, room.usedMysteries);
    room.round += 1;
    room.current = room.turns.length;
    room.turns.push(...turns);
    room.phase = "playing";
  },
  openVote: (room) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "stage") throw new Error("The vote is already open.");
    turn.status = "voting";
  },
  setVote: (room, { voterId, choice }) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "voting" || !voterId) throw new Error("Open the vote first.");
    if (turn.speakers.includes(voterId)) throw new Error("Players on stage cannot vote.");
    if (choice) turn.manualVotes[voterId] = choice;
    else delete turn.manualVotes[voterId];
  },
  reveal: async (room) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "voting") throw new Error("Open the vote first.");
    turn.votes = await currentVotes(room);
    turn.status = "revealed";
  },
  next: async (room) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "revealed") throw new Error("Reveal the answer first.");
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
    if (room.phase !== "leaderboard") throw new Error("Finish the current round first.");
    return startTiebreakOrFinish(room);
  },
  end: (room) => void (room.phase = "finished"),
  newGame: (room, { keepPlayers }) => {
    if (room.phase !== "finished") throw new Error("Finish the game first.");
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
  if (!room) return fail("Wrong room code or admin key", 403);
  const body = (await req.json()) as Body;
  const action = actions[body.action];
  if (!action) return fail("Unknown action");
  try {
    await action(room, body);
  } catch (error) {
    return fail((error as Error).message);
  }
  await fillPhotos(room);
  await saveRoom(room);
  return NextResponse.json(await view(room));
};
