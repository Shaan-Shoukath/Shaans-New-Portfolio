import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import type { BoardRow, Boards, GameMode } from "@/components/game/leaderboard-client";
import { isGameMode } from "@/components/game/leaderboard-client";
// Plain numbers, no three.js: safe on the server.
import { GAP_MIN, MAX_MULT, RING_POINTS } from "@/components/game3d/endless";
import { LEGS, PADS } from "@/components/game3d/world";

/**
 * Server side of the drone games' leaderboard (migration 012): one table, three boards
 * ("endless", "mission", "arcade"). The cached board read, the run token, and the
 * plausibility caps the score route checks. Server-only: node:crypto and next/cache.
 */

export const SCORES_TAG = "scores";
export const BOARD_SIZE = 10;

/** Today's date in Kochi, "YYYY-MM-DD". The Today board turns over at IST midnight. */
export function istDay(now = Date.now()): string {
  return new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
}

// ─── Reads ───────────────────────────────────────────────────────────────
// Cookie-less anon client, so it can be cached. RLS + column grants: this key only
// ever sees live rows, and only name, score, day, run_ref, mode, status, created_at.
// Throws on a failed query, so an outage is never cached.
const loadBoards = unstable_cache(
  async (mode: GameMode, day: string): Promise<Boards> => {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });
    const top = () =>
      supabase
        .from("game_scores")
        .select("name, score, day, run_ref")
        .eq("status", "live")
        .eq("mode", mode)
        .order("score", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(BOARD_SIZE);
    const [today, allTime] = await Promise.all([top().eq("day", day), top()]);
    if (today.error || allTime.error) throw new Error("scores unavailable");
    const rows = (data: unknown[] | null): BoardRow[] =>
      ((data ?? []) as { name: string; score: number; day: string; run_ref: string }[]).map((r) => ({
        name: r.name,
        score: r.score,
        day: r.day,
        ref: r.run_ref,
      }));
    return { today: rows(today.data), allTime: rows(allTime.data) };
  },
  ["game-scores-v2"],
  { tags: [SCORES_TAG], revalidate: 3600 },
);

/** One board's top 10s, today (IST) and all-time. null = offline (no env, or Supabase down). */
export async function getBoards(mode: GameMode): Promise<Boards | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  try {
    return await loadBoards(mode, istDay());
  } catch {
    return null;
  }
}

// ─── Run token ───────────────────────────────────────────────────────────
// Stateless: "<runId>.<seed>.<iat>.<mode>.<hmac>". Nothing is stored when a run starts:
// the HMAC proves this server issued this run id, seed and time for this board, and the
// unique run_id column makes each token good for one score.
export type RunClaims = { runId: string; seed: number; iat: number; mode: GameMode };

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

/** A fresh run: its own id and its own course seed. */
export function newRun(mode: GameMode, now = Date.now()): RunClaims {
  return { runId: randomUUID(), seed: randomInt(1, 2 ** 31 - 1), iat: now, mode };
}

export function signRun(claims: RunClaims, secret: string): string {
  const payload = `${claims.runId}.${claims.seed}.${claims.iat}.${claims.mode}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyRun(token: string, secret: string): RunClaims | null {
  const parts = token.split(".");
  if (parts.length !== 5) return null;
  const [runId, seed, iat, mode, mac] = parts;
  const want = Buffer.from(sign(`${runId}.${seed}.${iat}.${mode}`, secret));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (!/^[0-9a-f-]{36}$/.test(runId) || !/^\d{1,10}$/.test(seed) || !/^\d{10,16}$/.test(iat)) return null;
  if (!isGameMode(mode)) return null;
  return { runId, seed: Number(seed), iat: Number(iat), mode };
}

// ─── Plausibility caps ───────────────────────────────────────────────────
// Loose on purpose: each must pass every honest run. What they stop is "50,000 after
// ten seconds". Retune here when a game's scoring changes.

/** The quad tops out near 21 m/s (32 degrees of tilt against its drag); 30 is generous. */
const SIM_TOP_SPEED = 30;

// Endless (game3d/endless.ts): a ring is worth RING_POINTS x the streak multiplier,
// which tops out at MAX_MULT. Rings are at least GAP_MIN (40 m) apart, the first one
// too, so at SIM_TOP_SPEED a run of t seconds can fly at most t * 30 / 40 + 1 rings:
//
//   maxRings(t) = floor(0.75 t) + 1
//   maxScore(t) = 50 * maxRings(t) + 50        (10 points x5, plus one ring of slack)
//
// That is about 37.5 points a second. An honest run flies about 18 m/s with an
// average multiplier near x3: about 13 a second.
export function endlessMaxRings(durationMs: number) {
  return Math.floor(((durationMs / 1000) * SIM_TOP_SPEED) / GAP_MIN) + 1;
}
export function endlessMaxScore(durationMs: number) {
  return RING_POINTS * MAX_MULT * (endlessMaxRings(durationMs) + 1);
}

// Mission (game3d/sim.ts): ring +25; delivery +100, +0..50 for the centre of the pad,
// +3 per second under the leg's par; a crash costs 75. With n parcels the most a run
// can hold is 25 x rings(first n legs + the one in the air) + 150 n + 3 x the time
// saved against the straight line pad -> rings -> pad at top speed, which is also the
// least time n deliveries can take. A clean mission is 900-1,100 in about 190 s.
const SIM_LEG_MIN_S = LEGS.map((leg) => {
  const stops = [PADS[leg.from], ...leg.gates, PADS[leg.to]];
  let metres = 0;
  for (let i = 1; i < stops.length; i++) {
    metres += Math.hypot(stops[i].x - stops[i - 1].x, stops[i].y - stops[i - 1].y, stops[i].z - stops[i - 1].z);
  }
  return metres / SIM_TOP_SPEED;
});
export function missionMinDurationMs(parcels: number) {
  let s = 0;
  for (let i = 0; i < Math.min(parcels, LEGS.length); i++) s += SIM_LEG_MIN_S[i];
  return Math.floor(s * 1000);
}
export function missionMaxScore(parcels: number) {
  const n = Math.max(0, Math.min(parcels, LEGS.length));
  let points = n * 150;
  for (let i = 0; i < LEGS.length; i++) {
    if (i <= n) points += LEGS[i].gates.length * 25;
    if (i < n) points += Math.max(0, LEGS[i].par - SIM_LEG_MIN_S[i]) * 3;
  }
  return Math.ceil(points) + 15;
}

// Arcade (game/engine.ts): speed(t) = min(110 + 3.2 t, 240) units/s, score =
// dist / 50 + 5 per parcel, a parcel every 2.2 s at the soonest (the first at 2 s).
export function arcadeMaxParcels(durationMs: number) {
  return Math.floor(durationMs / 1000 / 2.2 + 2);
}
export function arcadeMaxScore(durationMs: number) {
  const t = durationMs / 1000;
  const tCap = (240 - 110) / 3.2;
  const ramp = (x: number) => 110 * x + 1.6 * x * x;
  const dist = t <= tCap ? ramp(t) : ramp(tCap) + 240 * (t - tCap);
  return Math.ceil(dist / 50 + 5 * arcadeMaxParcels(durationMs)) + 10;
}

/** Could this board's game have produced this run? (The wall clock is the route's check.) `parcels` = rings for endless. */
export function plausibleRun(mode: GameMode, run: { score: number; parcels: number; durationMs: number }): boolean {
  if (mode === "endless") return run.parcels <= endlessMaxRings(run.durationMs) && run.score <= endlessMaxScore(run.durationMs);
  if (mode === "mission") {
    return (
      run.parcels <= LEGS.length &&
      run.durationMs >= missionMinDurationMs(run.parcels) &&
      run.score <= missionMaxScore(run.parcels)
    );
  }
  return run.score <= arcadeMaxScore(run.durationMs) && run.parcels <= arcadeMaxParcels(run.durationMs);
}

/** A token is good for an hour; no run lasts longer. */
export const MAX_RUN_MS = 60 * 60 * 1000;
/** Clock skew + the frame or two between game over and the request. */
export const CLOCK_SLACK_MS = 2000;

// ─── Request helpers ─────────────────────────────────────────────────────
export function clientIp(headers: Headers): string {
  // Platform-set headers first: the first x-forwarded-for entry can be typed by the client.
  return (
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
    "unknown"
  );
}

/** Same salted hash as the guestbook: the raw IP is never stored. */
export function hashIp(ip: string): string {
  return createHash("sha256").update(`${process.env.GUESTBOOK_SALT ?? ""}:${ip}`).digest("hex").slice(0, 32);
}

/** Sliding-window limiter, in memory (per instance, resets on a cold start). The DB's daily cap is the backstop. */
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    const over = recent.length >= limit;
    if (!over) recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
    }
    return over;
  };
}
