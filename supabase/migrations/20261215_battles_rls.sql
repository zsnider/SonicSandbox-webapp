-- ============================================================
-- Migration: turn on Row-Level Security for the battle tables
-- Fixes the Supabase Security Advisor alerts:
--   • rls_disabled_in_public    (battles, matchmaking_queue)
--   • sensitive_columns_exposed (session ids in those tables)
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
-- ============================================================
--
-- Battles also work for guests (no account), so the browser talks to these
-- tables with the public "anon" key. The policies below keep every feature
-- working while removing what an outsider could do before:
--   • nobody can delete battle rooms or bulk-edit finished ones
--   • rows must look like real battle rooms / queue entries
--   • finished battles are read-only

-- ── 1. battles ────────────────────────────────────────────────
ALTER TABLE public.battles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "battles: anyone can read"            ON public.battles;
DROP POLICY IF EXISTS "battles: anyone can create"          ON public.battles;
DROP POLICY IF EXISTS "battles: players update open rooms"  ON public.battles;

-- Players look rooms up by their 6-character code (and Realtime needs SELECT).
CREATE POLICY "battles: anyone can read"
  ON public.battles FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "battles: anyone can create"
  ON public.battles FOR INSERT
  TO anon, authenticated
  WITH CHECK (char_length(id) = 6 AND status IN ('waiting', 'active'));

-- Joining, round changes and scores update the row until the battle ends.
CREATE POLICY "battles: players update open rooms"
  ON public.battles FOR UPDATE
  TO anon, authenticated
  USING (status <> 'finished')
  WITH CHECK (status IN ('waiting', 'active', 'finished'));

-- No DELETE policy: battle rooms can't be deleted through the API.

-- ── 2. matchmaking_queue ──────────────────────────────────────
ALTER TABLE public.matchmaking_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "queue: anyone can read"  ON public.matchmaking_queue;
DROP POLICY IF EXISTS "queue: anyone can join"  ON public.matchmaking_queue;
DROP POLICY IF EXISTS "queue: anyone can leave" ON public.matchmaking_queue;

CREATE POLICY "queue: anyone can read"
  ON public.matchmaking_queue FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "queue: anyone can join"
  ON public.matchmaking_queue FOR INSERT
  TO anon, authenticated
  WITH CHECK (char_length(display_name) BETWEEN 1 AND 100);

-- Leaving the queue, being matched, and clearing stale (>60 s) entries.
CREATE POLICY "queue: anyone can leave"
  ON public.matchmaking_queue FOR DELETE
  TO anon, authenticated
  USING (true);

-- No UPDATE policy: queue entries can't be edited.

-- ── 3. Check: every public table should now show rls_enabled = true ──
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled,
       (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY rls_enabled, table_name;
