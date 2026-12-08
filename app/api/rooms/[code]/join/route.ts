import { NextResponse } from "next/server";
import { profileId, profileUrlOf } from "@/lib/facebook";
import { claim, fail, keys, loadRoom, wakeMac } from "@/lib/server";
import { store } from "@/lib/store";

interface Body {
  name?: string;
  profileUrl?: string;
  device?: string;
}

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/join">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Fant ikke rommet", 404);
  const { name, profileUrl, device } = (await req.json()) as Body;
  const id = profileUrl && profileId(profileUrl.trim().replace(/^(?!https?:\/\/)/, "https://"));
  if (!name?.trim()) return fail("Skriv navnet ditt.");
  if (!id) return fail("Lim inn adressen til Facebook-profilen din, for eksempel facebook.com/navn.");
  const known = room.players.some((p) => p.id === id);
  if (!known && room.phase === "finished") return fail("Spillet er ferdig.");
  if (!(await claim(room.code, id, device))) return fail("Noen andre har valgt dette navnet.", 409);
  const player = { name: name.trim().slice(0, 40), profileUrl: profileUrlOf(id), at: Date.now() };
  if (!known && (await store.hsetnx(keys.joins(room.code), id, JSON.stringify(player)))) wakeMac();
  return NextResponse.json({ voterId: id });
};

export const DELETE = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/join">) => {
  const code = (await params).code.toUpperCase();
  const { id, device } = (await req.json()) as { id?: string; device?: string };
  if (id && device && (await store.hgetall(keys.claims(code)))[id] === device) await store.hdel(keys.claims(code), id);
  return NextResponse.json({ ok: true });
};
