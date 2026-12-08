import { NextResponse } from "next/server";
import { dictOf } from "@/lib/i18n";
import { fail, loadRoom, view } from "@/lib/server";

export const GET = async (req: Request, { params }: RouteContext<"/api/rooms/[code]">) => {
  const room = await loadRoom((await params).code);
  return room ? NextResponse.json(await view(room)) : fail(dictOf(req).roomNotFound, 404);
};
