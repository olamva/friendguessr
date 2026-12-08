import { NextResponse } from "next/server";
import { nameMatches, sortFriendSuggestions, SUGGESTION_PAGE } from "@/lib/facebook";
import { dictOf } from "@/lib/i18n";
import { fail, keys, loadRoom } from "@/lib/server";
import { store } from "@/lib/store";
import type { Friend } from "@/lib/types";

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]/people">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail(dictOf(req).roomNotFound, 404);
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const offset = Number(searchParams.get("offset")) || 0;
  const [peopleRaw, imported] = await Promise.all([store.get(keys.me()), store.scan("friends:player:")]);
  const people = JSON.parse(peopleRaw ?? "[]") as Friend[];
  const importedIds = new Set(imported.map(({ key }) => key.slice("friends:player:".length)));
  return NextResponse.json(
    query.length < 2
      ? []
      : sortFriendSuggestions(
          people.filter((f) => nameMatches(f.name, query)),
          importedIds,
        ).slice(offset, offset + SUGGESTION_PAGE),
  );
};
