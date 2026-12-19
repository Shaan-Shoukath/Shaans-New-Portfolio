-- 012: Leaderboards for the drone games. One table, three boards:
--   'endless' (the 3D endless run, the main board), 'mission' (3D parcels),
--   'arcade' (the 2D run). A score only ranks against its own mode.
-- Names, not initials: 2-16 letters, digits, space, . _ - (checked here and in the
-- route). The blocklist of slurs/profanity is checked in POST /api/game/score only
-- (BLOCKED_WORDS in src/components/game/leaderboard-client.ts), not here.
-- Idempotent: safe to re-run. Depends on nothing after 008 (not on 011).
--
-- Security model
--   anon (the public site, anon key):
--     * SELECT only 'live' rows (RLS) and only name, score, day, run_ref, mode,
--       status, created_at (column grants). Never id, run_id, ip_hash, parcels,
--       duration_ms, cause.
--     * No INSERT / UPDATE / DELETE: a score is only worth something if it was checked.
--   service_role (POST /api/game/score only, server-side key, bypasses RLS):
--     * INSERT after the route verified the name, the run token and plausibility.
--   authenticated (the admin, as for every other table here):
--     * SELECT / UPDATE / DELETE everything (hide, show, delete).

CREATE TABLE IF NOT EXISTS public.game_scores (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id      uuid NOT NULL UNIQUE,                -- one row per signed run token
  run_ref     text GENERATED ALWAYS AS (left(run_id::text, 8)) STORED, -- public: "that one's mine"
  mode        text NOT NULL,
  name        text NOT NULL,
  score       int  NOT NULL,
  parcels     int  NOT NULL DEFAULT 0,             -- rings for 'endless', parcels otherwise
  duration_ms int  NOT NULL DEFAULT 0,
  cause       text,
  day         date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date),
  ip_hash     text,
  status      text NOT NULL DEFAULT 'live',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Constraints are (re)created by name so the file can re-run.
ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_mode_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_mode_check
  CHECK (mode IN ('endless', 'mission', 'arcade'));

-- Same rule as NAME_RE (2-16 of A-Z a-z 0-9 space . _ -), already trimmed with single spaces.
ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_name_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_name_check
  CHECK (name ~ '^[A-Za-z0-9 ._-]{2,16}$' AND name = btrim(name) AND name !~ '\s{2,}');

ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_score_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_score_check
  CHECK (score BETWEEN 1 AND 1000000);

ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_parcels_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_parcels_check
  CHECK (parcels BETWEEN 0 AND 100000);

ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_duration_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_duration_check
  CHECK (duration_ms BETWEEN 0 AND 3600000);

ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_cause_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_cause_check
  CHECK (cause IS NULL OR cause ~ '^[a-z_-]{1,24}$');

ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_status_check;
ALTER TABLE public.game_scores ADD CONSTRAINT game_scores_status_check
  CHECK (status IN ('live', 'hidden'));

-- Each board for today, each board all-time, and the per-IP daily cap below.
CREATE INDEX IF NOT EXISTS game_scores_mode_day_score_idx ON public.game_scores (mode, day, score DESC);
CREATE INDEX IF NOT EXISTS game_scores_mode_score_idx ON public.game_scores (mode, score DESC);
CREATE INDEX IF NOT EXISTS game_scores_ip_day_idx ON public.game_scores (ip_hash, day);

-- ─── Insert guard ───────────────────────────────────────────────────────
-- Server-side day (IST) and timestamp, rows start 'live', and one IP hash can store
-- at most 50 scores a day (all boards together). The API's in-memory limiter resets
-- on every cold start; this backstop survives it. SECURITY DEFINER so the count is
-- not filtered by RLS.
CREATE OR REPLACE FUNCTION public.game_scores_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), 'anon') <> 'authenticated' THEN
    NEW.status := 'live';
    NEW.created_at := now();
    NEW.day := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  END IF;
  IF NEW.ip_hash IS NOT NULL AND (
    SELECT count(*) FROM public.game_scores
    WHERE ip_hash = NEW.ip_hash AND day = NEW.day
  ) >= 50 THEN
    RAISE EXCEPTION 'game_scores daily limit reached' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.game_scores_before_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS game_scores_before_insert ON public.game_scores;
CREATE TRIGGER game_scores_before_insert
  BEFORE INSERT ON public.game_scores
  FOR EACH ROW EXECUTE FUNCTION public.game_scores_before_insert();

-- ─── Privileges ─────────────────────────────────────────────────────────
-- Supabase grants ALL on new public tables to anon/authenticated by default; take
-- that back for anon and hand out exactly the columns the boards read.
REVOKE ALL ON public.game_scores FROM anon;
GRANT SELECT (name, score, day, run_ref, mode, status, created_at) ON public.game_scores TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_scores TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_scores TO service_role;

-- ─── RLS ────────────────────────────────────────────────────────────────
ALTER TABLE public.game_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read live game scores" ON public.game_scores;
CREATE POLICY "Public can read live game scores" ON public.game_scores
  FOR SELECT TO anon
  USING (status = 'live');

DROP POLICY IF EXISTS "Authenticated users full access to game scores" ON public.game_scores;
CREATE POLICY "Authenticated users full access to game scores" ON public.game_scores
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');
