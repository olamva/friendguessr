import { NextResponse } from "next/server";
import { dictOf } from "@/lib/i18n";
import { deleteRoom, fail, masterAuthError } from "@/lib/server";

export const DELETE = async (req: Request, { params }: RouteContext<"/api/admin/rooms/[code]">) => {
  const denied = masterAuthError(req);
  if (denied) return denied;
  return (await deleteRoom((await params).code)) ? NextResponse.json({ ok: true }) : fail(dictOf(req).roomNotFound, 404);
};
