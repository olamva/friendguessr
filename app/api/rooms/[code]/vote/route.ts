import { NextResponse } from "next/server";
import { dictOf } from "@/lib/i18n";
import { claim, fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/vote">) => {
  const t = dictOf(req);
  const room = await loadRoom((await params).code);
  if (!room) return fail(t.roomNotFound, 404);
  const { voterId, choice, device } = (await req.json()) as { voterId?: string; choice?: string; device?: string };
  const turn = room.turns[room.current];
  if (room.phase !== "playing" || turn?.status !== "voting") return fail(t.votingClosed);
  if (!voterId || turn.speakers.includes(voterId)) return fail(t.cannotVoteTurn);
  if (!choice || !turn.speakers.includes(choice)) return fail(t.pickOnStage);
  if (!room.players.some((p) => p.id === voterId)) return fail(t.joinFirst, 403);
  if (!(await claim(room.code, voterId, device))) return fail(t.nameTaken, 403);
  if (!(await store.hsetnx(keys.votes(room.code, turn.id), voterId, choice))) return fail(t.alreadyVoted, 409);
  return NextResponse.json({ ok: true });
};
