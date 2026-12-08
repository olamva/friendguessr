import { NextResponse } from "next/server";
import { profileId, profileUrlOf } from "@/lib/facebook";
import { dictOf } from "@/lib/i18n";
import { claim, fail, keys, loadRoom, wakeMac } from "@/lib/server";
import { store } from "@/lib/store";

interface Body {
  name?: string;
  profileUrl?: string;
  device?: string;
}

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/join">) => {
  const t = dictOf(req);
  const room = await loadRoom((await params).code);
  if (!room) return fail(t.roomNotFound, 404);
  const { name, profileUrl, device } = (await req.json()) as Body;
  const id = profileUrl && profileId(profileUrl.trim().replace(/^(?!https?:\/\/)/, "https://"));
  if (!name?.trim()) return fail(t.enterName);
  if (!id) return fail(t.pasteProfile);
  const known = room.players.some((p) => p.id === id);
  if (!known && room.phase === "finished") return fail(t.gameOver);
  if (!(await claim(room.code, id, device))) return fail(t.nameTaken, 409);
  const player = { name: name.trim().slice(0, 40), profileUrl: profileUrlOf(id), at: Date.now() };
  if (!known && (await store.hsetnx(keys.joins(room.code), id, JSON.stringify(player)))) wakeMac();
  return NextResponse.json({ voterId: id });
};

export const DELETE = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/join">) => {
  const code = (await params).code.toUpperCase();
  const room = await loadRoom(code);
  if (room?.phase === "playing" || room?.phase === "leaderboard") return fail(dictOf(req).noChangeMidGame, 409);
  const { id, device } = (await req.json()) as { id?: string; device?: string };
  if (id && device && (await store.hgetall(keys.claims(code)))[id] === device) await store.hdel(keys.claims(code), id);
  return NextResponse.json({ ok: true });
};
