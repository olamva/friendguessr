import { NextResponse } from "next/server";
import { fail, loadRoom, view } from "@/lib/server";

export const GET = async (_: Request, { params }: RouteContext<"/api/rooms/[code]">) => {
  const room = await loadRoom((await params).code);
  return room ? NextResponse.json(await view(room)) : fail("Fant ikke rommet", 404);
};
