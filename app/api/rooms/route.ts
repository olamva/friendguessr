import { NextResponse } from "next/server";
import { fail, loadRoom, saveRoom, setMacScraper } from "@/lib/server";
import { store } from "@/lib/store";
import type { Room } from "@/lib/types";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export const GET = async (req: Request) => {
  if (!process.env.SCRAPER_KEY || req.headers.get("x-scraper-key") !== process.env.SCRAPER_KEY) return fail("Feil skrapernøkkel", 403);
  const { enabled } = await setMacScraper({ at: Date.now() });
  const rooms = (await store.scan("room:")).flatMap((e) => (/^room:[A-Z]+$/.test(e.key) ? [JSON.parse(e.value) as Room] : []));
  return NextResponse.json({
    enabled,
    rooms: rooms.flatMap((r) => (r.phase !== "finished" ? [{ code: r.code, adminKey: r.adminKey }] : [])),
  });
};

export const POST = async () => {
  let code = "";
  do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
  while (await loadRoom(code));
  const adminKey = crypto.randomUUID();
  await saveRoom({ code, adminKey, phase: "lobby", round: 0, players: [], turns: [], current: 0, tiebreakPoints: {} });
  return NextResponse.json({ code, adminKey });
};
