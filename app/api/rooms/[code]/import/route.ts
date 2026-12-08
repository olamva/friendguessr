import { NextResponse } from "next/server";
import { adminRoom, fail, keys, sharePhotos } from "@/lib/server";
import { store } from "@/lib/store";
import type { Friend, ImportStatus } from "@/lib/types";

interface Body {
  playerId?: string;
  status: ImportStatus;
  friends: Friend[];
  family: Friend[];
}

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/import">) => {
  const room = await adminRoom(req, (await params).code);
  if (!room) return fail("Feil romkode eller adminnøkkel", 403);
  return NextResponse.json(JSON.parse((await store.get(keys.me())) ?? "[]"));
};

export const PATCH = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/import">) => {
  const room = await adminRoom(req, (await params).code);
  if (!room) return fail("Feil romkode eller adminnøkkel", 403);
  const { current } = (await req.json()) as { current?: string };
  await store.set(keys.scraper(room.code), JSON.stringify({ at: Date.now(), current }));
  return NextResponse.json({ ok: true });
};

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/import">) => {
  const room = await adminRoom(req, (await params).code);
  if (!room) return fail("Feil romkode eller adminnøkkel", 403);
  const { playerId, status, friends, family } = (await req.json()) as Body;
  if (!playerId) await store.set(keys.me(), JSON.stringify(friends));
  else {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return fail("Ukjent spiller", 404);
    if (status === "imported") {
      const me = JSON.parse((await store.get(keys.me())) ?? "[]") as Friend[];
      const known = me.find((f) => f.id === playerId);
      await store.set(
        keys.friends(playerId),
        JSON.stringify({ name: known?.name ?? player.name, photoUrl: known?.photoUrl ?? player.photoUrl, friends, family }),
      );
    }
    await store.hset(keys.imports(room.code), playerId, status);
  }
  await sharePhotos(room);
  return NextResponse.json({ ok: true });
};
