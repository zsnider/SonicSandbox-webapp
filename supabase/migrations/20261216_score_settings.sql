-- Store the settings each round was played with, so weighted scores can be
-- audited or recomputed if multipliers change. raw_score is re-asserted in
-- case the 2026-05-26 migration was never applied.
ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS raw_score INTEGER,
  ADD COLUMN IF NOT EXISTS settings  JSONB;
