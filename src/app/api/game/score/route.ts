import { revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { NAME_MAX, nameProblem, normalizeName } from "@/components/game/leaderboard-client";
import {
  BOARD_SIZE,
  CLOCK_SLACK_MS,
  MAX_RUN_MS,
  SCORES_TAG,
  clientIp,
  hashIp,
  plausibleRun,
  rateLimiter,
  verifyRun,
} from "@/lib/scores";

/**
 * POST /api/game/score: one finished run asks for a place on the board. The only
 * writer of game_scores, with the service role key (server-only; anon can't insert),
 * so every check here is the real gate: name rules + blocklist, signed run token,
 * one score per run (unique run_id), the token's age covers the run, a score that
 * game could have made in that time, and a per-IP-hash rate limit. The board comes
 * from the token, never from the body.
 */

const bodySchema = z.object({
  token: z.string().min(40).max(200),
  name: z.string().min(1).max(NAME_MAX * 4),
  score: z.number().int().min(1).max(1_000_000),
  parcels: z.number().int().min(0).max(100_000),
  durationMs: z.number().int().min(0).max(MAX_RUN_MS),
  cause: z.string().regex(/^[a-z_-]{1,24}$/),
  // Honeypot: the game always sends it empty.
  website: z.string().max(200).optional().default(""),
});

const limited = rateLimiter(10, 10 * 60 * 1000);
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const MAX_BODY = 2000;

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.GAME_TOKEN_SECRET;
  if (!url || !serviceKey || !secret) return fail(503, "The leaderboard is offline.");

  let json: unknown;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail(413, "Too big.");
    json = JSON.parse(raw);
  } catch {
    return fail(400, "That didn't come through.");
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return fail(400, "That score doesn't look right.");
  const body = parsed.data;

  // A filled honeypot gets a normal-looking reply and nothing is stored.
  if (body.website) return NextResponse.json({ rank: null }, { status: 201 });

  const name = normalizeName(body.name);
  const problem = nameProblem(name);
  if (problem) return fail(400, problem);

  const ipHash = hashIp(clientIp(req.headers));
  if (limited(ipHash)) return fail(429, "That's a lot of runs. Give it ten minutes.");

  const run = verifyRun(body.token, secret);
  if (!run) return fail(403, "That run isn't one of ours.");

  // The run can't have lasted longer than the time since its token was issued.
  const wall = Date.now() - run.iat;
  if (wall < body.durationMs - CLOCK_SLACK_MS || wall > MAX_RUN_MS || !plausibleRun(run.mode, body)) {
    return fail(422, "That run doesn't add up.");
  }

  // Created per request: the service role key never leaves this handler.
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: row, error } = await db
    .from("game_scores")
    .insert({
      run_id: run.runId,
      mode: run.mode,
      name,
      score: body.score,
      parcels: body.parcels,
      duration_ms: body.durationMs,
      cause: body.cause,
      ip_hash: ipHash,
    })
    .select("day")
    .single();
  if (error || !row) {
    if (error?.code === "23505") return fail(409, "That run is already on the board.");
    if (error && /daily limit/i.test(error.message)) return fail(429, "Enough for today. Come back tomorrow.");
    if (error?.code === "23514") return fail(400, "That score doesn't look right.");
    return fail(500, "Couldn't save it.");
  }

  // Place on today's board: live rows today with this score or better.
  const { count } = await db
    .from("game_scores")
    .select("id", { count: "exact", head: true })
    .eq("status", "live")
    .eq("mode", run.mode)
    .eq("day", row.day)
    .gte("score", body.score);
  const rank = typeof count === "number" && count > 0 ? count : null;
  // The all-time top 10 is a subset of today's top-10 candidates, so one check covers both.
  if (rank === null || rank <= BOARD_SIZE) revalidateTag(SCORES_TAG);

  return NextResponse.json({ rank }, { status: 201 });
}
