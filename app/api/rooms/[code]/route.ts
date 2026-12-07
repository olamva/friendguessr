import { NextResponse } from "next/server";
import { fail, keys, loadRoom, view } from "@/lib/server";
import { store } from "@/lib/store";

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]">) => {
  const room = await loadRoom((await params).code);
  if (!room) return fail("Fant ikke rommet", 404);
  if (req.headers.get("x-admin-key") === room.adminKey) await store.set(keys.host(room.code), String(Date.now()));
  return NextResponse.json(await view(room));
};
