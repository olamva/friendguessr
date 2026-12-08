import { NextResponse } from "next/server";
import { fold } from "@/lib/facebook";
import { fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";
import type { Friend } from "@/lib/types";

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/people">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Fant ikke rommet", 404);
  const query = fold(new URL(req.url).searchParams.get("q")?.trim() ?? "");
  const people = JSON.parse((await store.get(keys.me(room.code))) ?? "[]") as Friend[];
  return NextResponse.json(query.length < 2 ? [] : people.filter((f) => fold(f.name).includes(query)).slice(0, 8));
};
