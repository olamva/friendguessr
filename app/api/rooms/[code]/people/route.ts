import { NextResponse } from "next/server";
import { nameMatches } from "@/lib/facebook";
import { fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";
import type { Friend } from "@/lib/types";

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/people">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Fant ikke rommet", 404);
  const query = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  const people = JSON.parse((await store.get(keys.me())) ?? "[]") as Friend[];
  return NextResponse.json(query.length < 2 ? [] : people.filter((f) => nameMatches(f.name, query)).slice(0, 8));
};
