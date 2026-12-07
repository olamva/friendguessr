import { NextResponse } from "next/server";
import { fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/vote">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Room not found", 404);
  const { voterId, choice } = (await req.json()) as { voterId?: string; choice?: string };
  const turn = room.turns[room.current];
  if (room.phase !== "playing" || turn?.status !== "voting") return fail("The vote is closed.");
  if (!voterId || turn.speakers.includes(voterId)) return fail("You cannot vote in this turn.");
  if (!choice || !turn.speakers.includes(choice)) return fail("Pick one of the speakers.");
  const known = room.players.some((p) => p.id === voterId) || voterId in (await store.hgetall(keys.viewers(room.code)));
  if (!known) return fail("Join the room first.", 403);
  await store.hset(keys.votes(room.code, turn.id), voterId, choice);
  return NextResponse.json({ ok: true });
};
