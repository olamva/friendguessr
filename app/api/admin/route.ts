import { NextResponse } from "next/server";
import { masterAuthError, masterOverview, setMacScraper } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = async (req: Request) => masterAuthError(req) ?? NextResponse.json(await masterOverview());

export const PATCH = async (req: Request) =>
  masterAuthError(req) ?? NextResponse.json(await setMacScraper({ enabled: !!((await req.json()) as { enabled?: boolean }).enabled }));
