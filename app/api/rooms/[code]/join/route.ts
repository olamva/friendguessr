import { NextResponse } from "next/server";
import { profileId, profileUrlOf } from "@/lib/facebook";
import { fail, keys, loadRoom, wakeMac } from "@/lib/server";
import { store } from "@/lib/store";

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/join">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Fant ikke rommet", 404);
  const { name, profileUrl } = (await req.json()) as { name?: string; profileUrl?: string };
  const id = profileUrl && profileId(profileUrl.trim().replace(/^(?!https?:\/\/)/, "https://"));
  if (!name?.trim()) return fail("Skriv navnet ditt.");
  if (!id) return fail("Lim inn adressen til Facebook-profilen din, for eksempel facebook.com/navn.");
  if (room.players.some((p) => p.id === id)) return NextResponse.json({ voterId: id });
  if (room.phase !== "lobby" && room.phase !== "leaderboard") return fail("Vent til runden er ferdig.");
  const player = { name: name.trim().slice(0, 40), profileUrl: profileUrlOf(id), at: Date.now() };
  if (await store.hsetnx(keys.joins(room.code), id, JSON.stringify(player))) wakeMac();
  return NextResponse.json({ voterId: id });
};
