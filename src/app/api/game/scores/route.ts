import { NextResponse, type NextRequest } from "next/server";
import { isGameMode } from "@/components/game/leaderboard-client";
import { getBoards } from "@/lib/scores";

/**
 * GET /api/game/scores?mode=endless|mission|arcade: that board's top 10s, today (IST) and all-time.
 * Offline (no env, or Supabase down) is 200 { offline: true }, so the browser logs no error.
 */
export async function GET(req: NextRequest) {
  const asked = req.nextUrl.searchParams.get("mode");
  const boards = await getBoards(isGameMode(asked) ? asked : "endless");
  if (!boards) return NextResponse.json({ offline: true }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(boards, {
    headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" },
  });
}
