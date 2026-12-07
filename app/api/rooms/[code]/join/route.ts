import { NextResponse } from "next/server";
import { fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/join">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Room not found", 404);
  const nickname = String(((await req.json()) as { nickname?: string }).nickname ?? "").trim().slice(0, 24);
  if (!nickname) return fail("Give a nickname.");
  const viewerId = `v:${crypto.randomUUID().slice(0, 8)}`;
  await store.hset(keys.viewers(room.code), viewerId, nickname);
  return NextResponse.json({ viewerId });
};
