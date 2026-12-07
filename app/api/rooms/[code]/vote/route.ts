import { NextResponse } from "next/server";
import { fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/vote">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Fant ikke rommet", 404);
  const { voterId, choice } = (await req.json()) as { voterId?: string; choice?: string };
  const turn = room.turns[room.current];
  if (room.phase !== "playing" || turn?.status !== "voting") return fail("Avstemningen er stengt.");
  if (!voterId || turn.speakers.includes(voterId)) return fail("Du kan ikke stemme denne turen.");
  if (!choice || !turn.speakers.includes(choice)) return fail("Velg en av de to på scenen.");
  if (!room.players.some((p) => p.id === voterId)) return fail("Bli med i rommet først.", 403);
  if (!(await store.hsetnx(keys.votes(room.code, turn.id), voterId, choice))) return fail("Du har allerede stemt.", 409);
  return NextResponse.json({ ok: true });
};
