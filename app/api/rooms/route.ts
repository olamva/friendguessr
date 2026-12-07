import { NextResponse } from "next/server";
import { loadRoom, saveRoom } from "@/lib/server";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export const POST = async () => {
  let code = "";
  do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
  while (await loadRoom(code));
  const adminKey = crypto.randomUUID();
  await saveRoom({ code, adminKey, phase: "lobby", round: 0, players: [], turns: [], current: 0, tiebreakPoints: {} });
  return NextResponse.json({ code, adminKey });
};
