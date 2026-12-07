import { NextResponse } from "next/server";
import { masterAuthError, masterOverview } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = async (req: Request) => masterAuthError(req) ?? NextResponse.json(await masterOverview());
