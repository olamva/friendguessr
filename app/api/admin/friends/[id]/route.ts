import { NextResponse } from "next/server";
import { deleteImportedFriendList, masterAuthError } from "@/lib/server";

export const DELETE = async (req: Request, { params }: RouteContext<"/api/admin/friends/[id]">) => {
  const denied = masterAuthError(req);
  if (denied) return denied;
  await deleteImportedFriendList((await params).id);
  return NextResponse.json({ ok: true });
};
