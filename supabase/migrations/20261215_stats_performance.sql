-- ============================================================
-- Migration: faster stats queries + working "Reset" on the stats page
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
-- ============================================================

-- 1. Make sure the index the stats page relies on exists.
CREATE INDEX IF NOT EXISTS idx_scores_user_time
  ON public.scores (user_id, created_at DESC);

-- 2. Faster row-level security on SELECT.
--    Writing (select auth.uid()) lets Postgres evaluate it once per query
--    instead of once per row, which matters once a user has thousands of rounds.
DROP POLICY IF EXISTS "Users can read their own scores" ON public.scores;
DROP POLICY IF EXISTS "scores: owner can read"          ON public.scores;
CREATE POLICY "scores: owner can read"
  ON public.scores FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 3. The stats page's per-game "Reset" button deletes rows from the browser.
--    Without a DELETE policy it silently deletes nothing.
DROP POLICY IF EXISTS "scores: owner can delete" ON public.scores;
CREATE POLICY "scores: owner can delete"
  ON public.scores FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4. Same once-per-query trick for profiles reads by the owner is not needed:
--    profiles has a public SELECT policy (used for leaderboards/usernames).
