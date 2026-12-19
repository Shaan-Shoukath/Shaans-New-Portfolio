import { NextResponse, type NextRequest } from "next/server";
import { isGameMode } from "@/components/game/leaderboard-client";
import { clientIp, hashIp, newRun, rateLimiter, signRun } from "@/lib/scores";

/**
 * POST /api/game/run { mode: "endless" | "mission" | "arcade" }: a run starts.
 * Returns a signed token (bound to the board) and the run's seed (the endless course).
 * Nothing is stored. Without GAME_TOKEN_SECRET + SUPABASE_SERVICE_ROLE_KEY it answers
 * 200 { offline: true } (a 503 would log a console error on every run): the game plays offline.
 */

const limited = rateLimiter(60, 10 * 60 * 1000);

export async function POST(req: NextRequest) {
  const secret = process.env.GAME_TOKEN_SECRET;
  // Only hand out tokens when a score could actually be saved.
  if (!secret || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return NextResponse.json({ offline: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (limited(hashIp(clientIp(req.headers)))) return NextResponse.json({ error: "Slow down, pilot." }, { status: 429 });

  const body: unknown = await req.json().catch(() => null);
  const mode = body && typeof body === "object" ? (body as { mode?: unknown }).mode : undefined;
  if (!isGameMode(mode)) return NextResponse.json({ error: "Which game?" }, { status: 400 });

  const run = newRun(mode);
  return NextResponse.json({ token: signRun(run, secret), seed: run.seed }, { headers: { "Cache-Control": "no-store" } });
}
