import { NextResponse } from "next/server";
import { dictOf } from "@/lib/i18n";
import { adminRoom, fail, keys, sharePhotos } from "@/lib/server";
import { store } from "@/lib/store";
import { sortFriendSuggestions } from "@/lib/facebook";
import type { Friend, ImportStatus } from "@/lib/types";

interface Body {
  playerId?: string;
  status: ImportStatus;
  friends: Friend[];
  family: Friend[];
}

export const HEAD = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/import">) =>
  new Response(null, { status: (await adminRoom(req, (await params).code)) ? 204 : 403 });

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/import">) => {
  const room = await adminRoom(req, (await params).code);
  if (!room) return fail(dictOf(req).wrongAdminKey, 403);
  const [peopleRaw, imported] = await Promise.all([store.get(keys.me()), store.scan("friends:player:")]);
  const people = JSON.parse(peopleRaw ?? "[]") as Friend[];
  const importedIds = new Set(imported.map(({ key }) => key.slice("friends:player:".length)));
  return NextResponse.json(sortFriendSuggestions(people, importedIds));
};

export const POST = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/import">) => {
  const room = await adminRoom(req, (await params).code);
  if (!room) return fail(dictOf(req).wrongAdminKey, 403);
  const { playerId, status, friends, family } = (await req.json()) as Body;
  if (!playerId) await store.set(keys.me(), JSON.stringify(friends));
  else {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return fail(dictOf(req).unknownPlayer, 404);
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
