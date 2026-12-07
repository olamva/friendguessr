import { spawn } from "node:child_process";
import { NextResponse } from "next/server";
import { loadRoom, saveRoom } from "@/lib/server";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export const POST = async () => {
  let code = "";
  do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
  while (await loadRoom(code));
  const adminKey = crypto.randomUUID();
  await saveRoom({ code, adminKey, phase: "lobby", round: 0, players: [], turns: [], current: 0, tiebreakPoints: {} });
  if (process.env.SCRAPER_AUTOSTART)
    spawn(
      "node_modules/.bin/tsx",
      ["scraper/scrape.ts", "--room", code, "--key", adminKey, "--url", `http://127.0.0.1:${process.env.PORT}`, "--headless"],
      {
        stdio: "inherit",
      },
    );
  return NextResponse.json({ code, adminKey });
};
