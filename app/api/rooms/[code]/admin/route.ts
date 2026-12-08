import { NextResponse } from "next/server";
import { profileId } from "@/lib/facebook";
import { buildTiebreak, buildTurns, rerollMystery, scoreboard, tiebreakWinner, tiedGroup, unplayed } from "@/lib/game";
import { dictOf, errorText, type Dict } from "@/lib/i18n";
import { adminRoom, createRoom, currentVotes, fail, fillPhotos, keys, loadData, readyPlayers, saveRoom, view, wakeMac } from "@/lib/server";
import { logReroll, store } from "@/lib/store";
import type { Room } from "@/lib/types";

interface Body {
  action: string;
  name?: string;
  profileUrl?: string;
  id?: string;
  voterId?: string;
  choice?: string | null;
}

const startTiebreakOrFinish = async (room: Room) => {
  const ids = room.players.map((p) => p.id);
  const group = tiedGroup(ids, scoreboard(room.turns), room.tiebreakPoints);
  if (!group) return void (room.phase = "finished");
  room.turns.push(buildTiebreak(group, room.players, await loadData(room), room.turns, undefined, room.usedMysteries));
  room.current = room.turns.length - 1;
  room.phase = "playing";
};

const addTurns = async (room: Room, t: Dict) => {
  const [imports, data] = await Promise.all([store.hgetall(keys.imports(room.code)), loadData(room)]);
  const ready = readyPlayers(room, imports, data);
  const pending = room.players.filter((p) => !ready.includes(p));
  if (room.phase === "lobby" && pending.length) throw new Error(t.notImported(pending.map((p) => p.name).join(", ")));
  const speakers = unplayed(
    ready.map((p) => p.id),
    room.turns,
  );
  if (!speakers.length) throw new Error(t.everyonePlayed);
  room.current = room.turns.length;
  room.turns.push(...buildTurns(ready, data, room.turns, undefined, room.usedMysteries, speakers));
};

const actions: Record<string, (room: Room, body: Body, t: Dict) => Promise<void> | void> = {
  addPlayer: (room, { name, profileUrl }, t) => {
    if (room.phase === "finished") throw new Error(t.gameOver);
    const id = profileUrl && profileId(profileUrl);
    if (!name?.trim() || !id) throw new Error(t.nameAndLink);
    if (room.players.some((p) => p.id === id)) throw new Error(t.alreadyIn);
    room.players.push({ id, name: name.trim(), profileUrl: profileUrl! });
  },
  removePlayer: async (room, { id }, t) => {
    if (room.phase !== "lobby") throw new Error(t.removeBeforeStart);
    room.players = room.players.filter((p) => p.id !== id);
    await Promise.all([store.hdel(keys.joins(room.code), id), store.hdel(keys.claims(room.code), id)]);
  },
  retryImport: async (room, { id }, t) => {
    if (!id) throw new Error(t.pickPlayer);
    await store.hdel(keys.imports(room.code), id);
  },
  start: async (room, _, t) => {
    if (room.phase !== "lobby") throw new Error(t.alreadyStarted);
    await addTurns(room, t);
    room.phase = "playing";
  },
  reroll: async (room, _, t) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "intro") throw new Error(t.photoShown);
    logReroll(room.code, turn);
    room.turns[room.current] = rerollMystery(turn, room.players, await loadData(room), room.turns, room.usedMysteries);
  },
  showPhoto: (room, _, t) => {
    const turn = room.turns[room.current];
    if (!turn || turn.status === "voting" || turn.status === "revealed") throw new Error(t.photoShown);
    turn.status = "voting";
    turn.votingAt = Date.now();
  },
  setVote: (room, { voterId, choice }, t) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "voting" || !voterId) throw new Error(t.openVoteFirst);
    if (turn.speakers.includes(voterId)) throw new Error(t.onStageCannotVote);
    if (choice) turn.manualVotes[voterId] = choice;
    else delete turn.manualVotes[voterId];
  },
  reveal: async (room, _, t) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "voting") throw new Error(t.openVoteFirst);
    turn.votes = await currentVotes(room);
    turn.status = "revealed";
  },
  next: async (room, _, t) => {
    const turn = room.turns[room.current];
    if (turn?.status !== "revealed") throw new Error(t.showAnswerFirst);
    if (!turn.tiebreak) return void (room.phase = "leaderboard");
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
  },
  continue: async (room, _, t) => {
    if (room.phase !== "leaderboard") throw new Error(t.showAnswerFirst);
    if (room.current < room.turns.length - 1) room.current += 1;
    else await addTurns(room, t);
    room.phase = "playing";
  },
  finish: (room, _, t) => {
    if (room.phase !== "leaderboard") throw new Error(t.showAnswerFirst);
    return startTiebreakOrFinish(room);
  },
  end: (room) => void (room.phase = "finished"),
  newGame: (room, _, t) => {
    if (room.phase !== "finished") throw new Error(t.endGameFirst);
    const usedMysteries = [...(room.usedMysteries ?? []), ...room.turns.map((t) => t.mystery.id)];
    Object.assign(room, {
      phase: "lobby",
      turns: [],
      current: 0,
      tiebreakPoints: {},
      usedMysteries,
      rounds: [...(room.rounds ?? []), scoreboard(room.turns)],
    });
  },
  newRoom: async (room, _, t) => {
    if (room.phase !== "finished") throw new Error(t.endGameFirst);
    room.nextCode = (await createRoom(room.adminKey)).code;
  },
};

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/admin">) => {
  const room = await adminRoom(req, (await params).code);
  return room ? NextResponse.json({ photoUrl: room.turns[room.current]?.mystery.photoUrl }) : fail(dictOf(req).wrongAdminKey, 403);
};

const queues = new Map<string, Promise<unknown>>();

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/admin">) => {
  const code = (await params).code.toUpperCase();
  const next = (queues.get(code) ?? Promise.resolve()).then(() => handle(req, code));
  queues.set(
    code,
    next.catch(() => {}),
  );
  return next;
};

const handle = async (req: Request, code: string) => {
  const t = dictOf(req);
  const room = await adminRoom(req, code);
  if (!room) return fail(t.wrongAdminKey, 403);
  const body = (await req.json()) as Body;
  const action = actions[body.action];
  if (!action) return fail(t.unknownAction);
  if (room.nextCode) return body.action === "newRoom" ? NextResponse.json(await view(room)) : fail(t.roomClosed);
  try {
    await action(room, body, t);
  } catch (error) {
    return fail(errorText(t, error));
  }
  await fillPhotos(room);
  await saveRoom(room);
  if (body.action === "addPlayer" || body.action === "retryImport") wakeMac();
  return NextResponse.json(await view(room));
};
