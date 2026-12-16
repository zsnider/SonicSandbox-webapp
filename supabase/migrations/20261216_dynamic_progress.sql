-- ============================================================
-- Dynamic mode: each player's level per game, so they pick up where
-- they left off on any device. Run once in Supabase → SQL Editor.
-- Safe to re-run.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.dynamic_progress (
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game       text        NOT NULL CHECK (char_length(game) BETWEEN 1 AND 40),
  level      integer     NOT NULL CHECK (level BETWEEN 1 AND 100),
  best       integer     NOT NULL CHECK (best  BETWEEN 1 AND 100),
  rounds     integer     NOT NULL DEFAULT 0 CHECK (rounds >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game)
);

ALTER TABLE public.dynamic_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dynamic_progress: read own"   ON public.dynamic_progress;
DROP POLICY IF EXISTS "dynamic_progress: insert own" ON public.dynamic_progress;
DROP POLICY IF EXISTS "dynamic_progress: update own" ON public.dynamic_progress;

CREATE POLICY "dynamic_progress: read own"
  ON public.dynamic_progress FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "dynamic_progress: insert own"
  ON public.dynamic_progress FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "dynamic_progress: update own"
  ON public.dynamic_progress FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
