import { NextResponse } from "next/server";
import { createRoom, fail } from "@/lib/server";
import { store } from "@/lib/store";
import type { Room } from "@/lib/types";

export const GET = async (req: Request) => {
  if (!process.env.SCRAPER_KEY || req.headers.get("x-scraper-key") !== process.env.SCRAPER_KEY) return fail("Feil skrapernøkkel", 403);
  const rooms = (await store.scan("room:")).flatMap((e) => (/^room:[A-Z]+$/.test(e.key) ? [JSON.parse(e.value) as Room] : []));
  return NextResponse.json(rooms.flatMap((r) => (r.phase !== "finished" ? [{ code: r.code, adminKey: r.adminKey }] : [])));
};

export const POST = async () => {
  const { code, adminKey } = await createRoom();
  return NextResponse.json({ code, adminKey });
};
