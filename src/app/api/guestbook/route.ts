import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  BOARD_H,
  BOARD_W,
  MARKER_VALUES,
  MAX_POINTS,
  MAX_STROKES,
  NAME_MAX,
  NOTE_MAX,
  WIDTHS,
} from "@/components/guestbook/board";

/**
 * POST /api/guestbook: a visitor signs the bench's whiteboard.
 * The row is stored as 'pending' (the DB forces it too) and only shows on the
 * site after Shaan approves it in /admin/guestbook. Never returns other rows.
 */

const strokeSchema = z.object({
  c: z.string().refine((c) => MARKER_VALUES.includes(c), "Unknown marker"),
  w: z.number().refine((w) => (WIDTHS as readonly number[]).includes(w), "Unknown width"),
  p: z
    .array(z.number().int())
    .min(2)
    .refine((p) => p.length % 2 === 0, "Points come in x,y pairs")
    .refine(
      (p) => p.every((v, i) => v >= 0 && v <= (i % 2 === 0 ? BOARD_W : BOARD_H)),
      "Point outside the board"
    ),
});

const bodySchema = z
  .object({
    name: z.string().trim().min(1, "Add your name").max(NAME_MAX, "Name is too long"),
    note: z.string().trim().max(NOTE_MAX, "Note is too long").optional().default(""),
    strokes: z.array(strokeSchema).max(MAX_STROKES, "Too many strokes").default([]),
    // Honeypot: hidden from people, bots fill it.
    website: z.string().optional().default(""),
  })
  .refine((b) => b.strokes.reduce((n, s) => n + s.p.length / 2, 0) <= MAX_POINTS, "Too much ink")
  .refine((b) => b.strokes.length > 0 || b.note.length > 0, "Draw something or leave a note");

// Per-IP limit: 3 marks per 10 minutes. In-memory, so it resets on every cold
// start and is per serverless instance; the DB's 300-pending cap is the backstop.
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 3;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  const over = recent.length >= LIMIT;
  if (!over) recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  }
  return over;
}

function clientIp(req: NextRequest): string {
  // Platform-set headers first: the first x-forwarded-for entry can be typed by the client.
  return (
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
    "unknown"
  );
}

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return fail(503, "The guestbook is offline right now.");

  if (Number(req.headers.get("content-length") ?? 0) > 64_000) return fail(413, "That drawing is too big.");

  let json: unknown;
  try {
    // Content-Length can be missing (chunked), so cap the real body size too.
    const raw = await req.text();
    if (raw.length > 64_000) return fail(413, "That drawing is too big.");
    json = JSON.parse(raw);
  } catch {
    return fail(400, "That didn't come through. Try again?");
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Check the form.");
  const body = parsed.data;

  // A filled honeypot gets a normal-looking reply and nothing is stored.
  if (body.website) return NextResponse.json({ id: randomUUID() }, { status: 201 });

  const ip = clientIp(req);
  if (limited(ip)) return fail(429, "That's a lot of marks. Give it ten minutes.");

  const salt = process.env.GUESTBOOK_SALT ?? "";
  const ipHash = createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);

  // We pick the id: anon can't read pending rows back, so the insert returns nothing.
  const id = randomUUID();
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await supabase.from("guestbook").insert({
    id,
    name: body.name,
    note: body.note || null,
    strokes: body.strokes,
    width: BOARD_W,
    height: BOARD_H,
    ip_hash: ipHash,
  });
  if (error) {
    if (/queue is full/i.test(error.message)) {
      return fail(503, "The board is full until Shaan catches up. Try again later.");
    }
    return fail(500, "Couldn't save it. Try again?");
  }

  return NextResponse.json({ id }, { status: 201 });
}
