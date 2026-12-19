/**
 * Browser side of the drone games' leaderboard (migration 012). None of these calls
 * ever throws: a dead network, missing env vars on the server or a rejected score
 * all come back as null, and the game carries on with local scores only.
 *
 * No server imports here: the name rules are shared with the score route, and this
 * file ships only in the game chunks (loaded on Play).
 */

/** Three boards: the 3D endless run (the main one), the 3D parcel mission, the 2D arcade. */
export type GameMode = "endless" | "mission" | "arcade";
export const GAME_MODES: readonly GameMode[] = ["endless", "mission", "arcade"];
export const isGameMode = (v: unknown): v is GameMode => v === "endless" || v === "mission" || v === "arcade";

/** `ref` is the first 8 characters of the run id: enough to spot your own rows. */
export type BoardRow = { name: string; score: number; day: string; ref: string };
export type Boards = { today: BoardRow[]; allTime: BoardRow[] };

// ─── Names ───────────────────────────────────────────────────────────────

export const NAME_MIN = 2;
export const NAME_MAX = 16;
/** Letters, digits, space, dot, underscore, hyphen. The DB has the same CHECK (012). */
export const NAME_RE = /^[A-Za-z0-9 ._-]{2,16}$/;

/**
 * Words a board name may not contain. Matched as substrings of the name lowercased
 * with everything but a-z and 0-9 stripped, so "F.U.C.K" and "f u c k" are caught.
 * Short words that hide inside ordinary names ("ass" in Hassan, "cock" in cockpit,
 * "pedo" in torpedo) are left out on purpose. Checked in the score route (and here,
 * to answer at once); the DB only checks the format.
 */
export const BLOCKED_WORDS: readonly string[] = [
  "fuck", "fck", "fuq", "shit", "cunt", "bitch", "biatch", "nigg", "faggot", "fagot", "whore", "slut",
  "rapist", "retard", "nazi", "hitler", "kike", "chink", "twat", "pussy", "penis", "vagina", "dildo", "porn",
  "boob", "bastard", "asshole", "jizz", "kkk", "molest",
  // Malayalam and Hindi, transliterated
  "myre", "myru", "thayoli", "kunne", "koothi", "poorimon", "chutiya", "chutia", "chootiya",
  "bhenchod", "behenchod", "benchod", "madarchod", "maderchod", "bsdk", "bhosdi", "gandu",
];
// Left out after checking real names and places: fuk (Fukuda), niga (Nigam), wank (Wankhede),
// paki (Pakistan), randi (Randi), kunna (Kunnamkulam), cum (document), sex (Essex), anal (analyst).

/** Trim and collapse whitespace. */
export const normalizeName = (raw: string) => raw.replace(/\s+/g, " ").trim();

/** Why a name can't go on the board, or null when it can. Takes a normalized name. */
export function nameProblem(name: string): string | null {
  if (name.length < NAME_MIN) return `At least ${NAME_MIN} characters.`;
  if (name.length > NAME_MAX) return `${NAME_MAX} characters at most.`;
  if (!NAME_RE.test(name)) return "Letters, digits, space, . _ and - only.";
  const flat = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (flat.length < NAME_MIN) return "Needs a letter or a digit.";
  if (BLOCKED_WORDS.some((w) => flat.includes(w))) return "Pick another name.";
  return null;
}

// ─── What this browser remembers ─────────────────────────────────────────

const NAME_KEY = "kochi-drone-name";
const RUNS_KEY = "kochi-drone-runs";

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: it lasts for this visit only */
  }
}

export const lastName = () => read(NAME_KEY) ?? "";
export const rememberName = (name: string) => write(NAME_KEY, name);

/** Refs of the runs this browser submitted (newest first, 50 at most): the board marks them "you". */
export const myRefs = (): string[] => (read(RUNS_KEY) ?? "").split(",").filter(Boolean);
export function rememberRun(token: string) {
  const ref = token.slice(0, 8);
  write(RUNS_KEY, [ref, ...myRefs().filter((r) => r !== ref)].slice(0, 50).join(","));
}

// ─── Calls ───────────────────────────────────────────────────────────────

async function call<T>(url: string, init?: RequestInit, timeoutMs = 8000): Promise<T | null> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
  cache: "no-store",
});

export type Run = { token: string; seed: number };

/**
 * Call when a run starts. The token must come back with the score; `seed` drives the
 * endless course. null = leaderboard offline ({ offline: true }, or no answer): play on
 * with a local seed, no submit.
 */
export async function startRun(mode: GameMode, timeoutMs = 8000): Promise<Run | null> {
  const data = await call<{ token?: unknown; seed?: unknown }>("/api/game/run", post({ mode }), timeoutMs);
  if (!data || typeof data.token !== "string" || typeof data.seed !== "number") return null;
  return { token: data.token, seed: data.seed };
}

export type Submit = { ok: true; rank: number | null } | { ok: false; error: string };

/** Sends one finished run under a name. The board is the one the token was issued for. */
export async function submitScore(input: {
  token: string;
  name: string;
  score: number;
  parcels: number;
  durationMs: number;
  cause: string;
}): Promise<Submit> {
  const name = normalizeName(input.name);
  const problem = nameProblem(name);
  if (problem) return { ok: false, error: problem };
  try {
    const res = await fetch("/api/game/score", { ...post({ ...input, name, website: "" }), signal: AbortSignal.timeout(8000) });
    const data = (await res.json().catch(() => ({}))) as { rank?: unknown; error?: unknown };
    if (!res.ok) return { ok: false, error: typeof data.error === "string" ? data.error : "Couldn't save it." };
    rememberName(name);
    rememberRun(input.token);
    return { ok: true, rank: typeof data.rank === "number" ? data.rank : null };
  } catch {
    return { ok: false, error: "The leaderboard didn't answer. Your score still counts here." };
  }
}

const rows = (v: unknown): BoardRow[] =>
  Array.isArray(v)
    ? v.filter(
        (r): r is BoardRow =>
          !!r && typeof r.name === "string" && typeof r.score === "number" && typeof r.day === "string" && typeof r.ref === "string",
      )
    : [];

/** One board's top 10s, today (IST) and all-time. null = offline. `fresh` skips the CDN copy. */
export async function fetchBoard(mode: GameMode, fresh = false): Promise<Boards | null> {
  const data = await call<{ today?: unknown; allTime?: unknown; offline?: unknown }>(
    `/api/game/scores?mode=${mode}${fresh ? `&t=${Date.now()}` : ""}`,
  );
  if (!data || data.offline) return null;
  return { today: rows(data.today), allTime: rows(data.allTime) };
}
