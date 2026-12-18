-- 011: Guestbook. Visitors leave a doodle + name + short note on the bench's
-- whiteboard. Every entry starts 'pending'; only approved rows reach the site.
-- Idempotent: safe to re-run.
--
-- Security model
--   anon (the public site + /api/guestbook, both use the anon key):
--     * INSERT only the visitor columns (column grants). It cannot set status,
--       approved_at or created_at, and a trigger forces 'pending' anyway.
--     * SELECT only approved rows (RLS) and only the safe columns (column
--       grants): ip_hash is never readable with the anon key.
--   authenticated (the admin, same rule as every other table here):
--     * SELECT / UPDATE / DELETE everything.

CREATE TABLE IF NOT EXISTS guestbook (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  note        text,
  strokes     jsonb NOT NULL DEFAULT '[]'::jsonb,
  width       int  NOT NULL DEFAULT 320,
  height      int  NOT NULL DEFAULT 200,
  status      text NOT NULL DEFAULT 'pending',
  created_at  timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  ip_hash     text
);

-- Constraints are (re)created by name so the file can re-run.
ALTER TABLE guestbook DROP CONSTRAINT IF EXISTS guestbook_name_check;
ALTER TABLE guestbook ADD CONSTRAINT guestbook_name_check
  CHECK (char_length(btrim(name)) BETWEEN 1 AND 40);

ALTER TABLE guestbook DROP CONSTRAINT IF EXISTS guestbook_note_check;
ALTER TABLE guestbook ADD CONSTRAINT guestbook_note_check
  CHECK (note IS NULL OR char_length(note) <= 140);

ALTER TABLE guestbook DROP CONSTRAINT IF EXISTS guestbook_status_check;
ALTER TABLE guestbook ADD CONSTRAINT guestbook_status_check
  CHECK (status IN ('pending', 'approved', 'hidden'));

-- Strokes: a JSON array of at most 200 strokes, ~48 KB of text at most
-- (4000 points of "320," is ~32 KB). The API validates palette, widths and
-- coordinates; this is the backstop for anyone posting with the anon key.
ALTER TABLE guestbook DROP CONSTRAINT IF EXISTS guestbook_strokes_check;
ALTER TABLE guestbook ADD CONSTRAINT guestbook_strokes_check
  CHECK (
    jsonb_typeof(strokes) = 'array'
    AND jsonb_array_length(strokes) <= 200
    AND octet_length(strokes::text) < 48000
  );

ALTER TABLE guestbook DROP CONSTRAINT IF EXISTS guestbook_size_check;
ALTER TABLE guestbook ADD CONSTRAINT guestbook_size_check
  CHECK (width BETWEEN 16 AND 1024 AND height BETWEEN 16 AND 1024);

-- A mark needs a doodle or a note (keyboard visitors can leave a note only).
ALTER TABLE guestbook DROP CONSTRAINT IF EXISTS guestbook_content_check;
ALTER TABLE guestbook ADD CONSTRAINT guestbook_content_check
  CHECK (jsonb_array_length(strokes) > 0 OR char_length(btrim(coalesce(note, ''))) > 0);

CREATE INDEX IF NOT EXISTS guestbook_status_created_idx
  ON guestbook (status, created_at DESC);

-- ─── Insert guard ───────────────────────────────────────────────────────
-- Runs for every insert. Non-admin inserts are forced to 'pending' with server
-- timestamps, and the queue is capped at 300 pending rows so a script with the
-- public anon key can't flood the table. SECURITY DEFINER so the count sees
-- pending rows that RLS hides from anon.
CREATE OR REPLACE FUNCTION guestbook_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), 'anon') <> 'authenticated' THEN
    NEW.status := 'pending';
    NEW.approved_at := NULL;
    NEW.created_at := now();
    -- Same stroke rules as the API, so a script posting straight to the table
    -- with the anon key can't store shapes that would break the admin preview.
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(NEW.strokes) AS st
      WHERE jsonb_typeof(st) <> 'object'
         OR (st->>'c') IS NULL OR (st->>'c') NOT IN ('#1b1d1a', '#e2541a', '#2457c5', '#1d7a46')
         OR (st->>'w') IS NULL OR (st->>'w') NOT IN ('2', '4', '8')
         OR jsonb_typeof(st->'p') <> 'array'
         OR jsonb_array_length(st->'p') % 2 <> 0
         OR EXISTS (
           SELECT 1 FROM jsonb_array_elements(st->'p') WITH ORDINALITY AS pt(v, i)
           WHERE jsonb_typeof(pt.v) <> 'number'
              OR (pt.v)::numeric < 0
              OR (pt.v)::numeric > CASE WHEN pt.i % 2 = 1 THEN 320 ELSE 200 END
         )
    ) THEN
      RAISE EXCEPTION 'invalid guestbook strokes' USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(*) FROM public.guestbook WHERE status = 'pending') >= 300 THEN
      RAISE EXCEPTION 'guestbook queue is full' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  NEW.name := btrim(NEW.name);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION guestbook_before_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guestbook_before_insert ON guestbook;
CREATE TRIGGER guestbook_before_insert
  BEFORE INSERT ON guestbook
  FOR EACH ROW EXECUTE FUNCTION guestbook_before_insert();

-- ─── Privileges ─────────────────────────────────────────────────────────
-- Supabase grants ALL on new public tables to anon/authenticated by default;
-- take that back for anon and hand out exactly the columns it needs.
REVOKE ALL ON guestbook FROM anon;
GRANT INSERT (id, name, note, strokes, width, height, ip_hash) ON guestbook TO anon;
-- status is readable so the wall can filter on it (RLS already limits anon to approved rows).
GRANT SELECT (id, name, note, strokes, width, height, status, created_at, approved_at) ON guestbook TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON guestbook TO authenticated;

-- ─── RLS ────────────────────────────────────────────────────────────────
ALTER TABLE guestbook ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read approved guestbook" ON guestbook;
CREATE POLICY "Public can read approved guestbook" ON guestbook
  FOR SELECT TO anon
  USING (status = 'approved');

DROP POLICY IF EXISTS "Public can sign the guestbook" ON guestbook;
CREATE POLICY "Public can sign the guestbook" ON guestbook
  FOR INSERT TO anon
  WITH CHECK (status = 'pending' AND approved_at IS NULL);

DROP POLICY IF EXISTS "Authenticated users full access to guestbook" ON guestbook;
CREATE POLICY "Authenticated users full access to guestbook" ON guestbook
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');
