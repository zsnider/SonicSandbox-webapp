-- ============================================================
-- Community leaderboards: Ear Score (overall) and Daily Training.
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- Players only appear once they've set a username, and can hide
-- themselves with profiles.leaderboard_hidden (toggle on /community/).
-- The functions are SECURITY DEFINER so they can rank everyone while
-- the tables keep their "read own rows" policies. They return only
-- username, score and rank, never user ids or emails.
-- ============================================================

-- 1. Opt-out flag
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS leaderboard_hidden boolean NOT NULL DEFAULT false;

-- 2. Fast lookup of Daily Training sessions by plan date
--    (daily.js saves settings.date = the player's local date of that day's drills)
CREATE INDEX IF NOT EXISTS idx_scores_daily_date
  ON public.scores ((settings->>'date'), user_id, created_at)
  WHERE game = 'daily-training';

-- 3. Ear Score for every player (mirrors ear-score.js; keep in sync —
--    `node tools/check-scoring.js` compares this table with ear-score.js)
CREATE OR REPLACE FUNCTION public.ear_score_weights()
RETURNS TABLE (game text, levels int, weight numeric)
LANGUAGE sql IMMUTABLE
AS $$
  VALUES
    -- EAR_SCORE_WEIGHTS_START
    ('freq-quiz',              12, 3.79),
    ('eq-match',               14, 6.40),
    ('quick-eq',                7, 3.52),
    ('freq-hunter',             5, 1.80),
    ('compressor',              6, 2.80),
    ('quick-compress',          4, 2.50),
    ('level-logic',             8, 4.60),
    ('spatial-specialist',      6, 1.30),
    ('reverb-master',           5, 2.20),
    ('delay-master',            5, 2.60),
    ('distortion-master',       4, 2.20),
    ('signal-chain-architect',  7, 3.52),
    ('chord-quiz',              5, 2.50),
    ('interval-master',         8, 3.00),
    ('progression-detection',   5, 1.90),
    ('scale-quiz',              7, 2.76),
    ('scale-sight',             6, 1.85),
    ('staff-specialist',        6, 1.60)
    -- EAR_SCORE_WEIGHTS_END
$$;

-- Overall leaderboard: top p_limit players by Ear Score, plus the caller's
-- own row (is_me) if they're outside the top.
CREATE OR REPLACE FUNCTION public.leaderboard_ear_score(p_limit int DEFAULT 50)
RETURNS TABLE (rank bigint, username text, score int, games_rated int, is_me boolean)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH w AS (SELECT * FROM public.ear_score_weights()),
  total AS (SELECT sum(weight) AS t FROM w),
  per_user AS (
    SELECT dp.user_id,
           round(1000 * sum(w.weight * LEAST(dp.level, w.levels)::numeric / w.levels) / (SELECT t FROM total))::int AS score,
           count(*)::int AS games_rated
    FROM public.dynamic_progress dp
    JOIN w ON w.game = dp.game
    WHERE dp.rounds > 0
    GROUP BY dp.user_id
  ),
  ranked AS (
    SELECT rank() OVER (ORDER BY pu.score DESC) AS rank,
           p.username, pu.score, pu.games_rated,
           (pu.user_id = auth.uid()) AS is_me,
           row_number() OVER (ORDER BY pu.score DESC, pu.games_rated DESC, p.username) AS rn
    FROM per_user pu
    JOIN public.profiles p ON p.id = pu.user_id
    WHERE p.username IS NOT NULL AND NOT p.leaderboard_hidden AND pu.score > 0
  )
  SELECT rank, username, score, games_rated, is_me
  FROM ranked
  WHERE rn <= LEAST(GREATEST(p_limit, 1), 200) OR is_me
  ORDER BY rn;
$$;

-- Daily Training leaderboard. p_date is the plan date (YYYY-MM-DD); p_days > 1
-- sums the sessions of the p_days dates ending on p_date (e.g. 7 = this week).
-- Only each player's first finished session per date counts.
CREATE OR REPLACE FUNCTION public.leaderboard_daily(p_date text, p_days int DEFAULT 1, p_limit int DEFAULT 50)
RETURNS TABLE (rank bigint, username text, score int, days_played int, is_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end  date;
  v_days int := LEAST(GREATEST(COALESCE(p_days, 1), 1), 31);
BEGIN
  BEGIN
    v_end := p_date::date;
  EXCEPTION WHEN others THEN
    RETURN;                                   -- not a date: empty result
  END;
  RETURN QUERY
  WITH dates AS (
    SELECT to_char(v_end - i, 'YYYY-MM-DD') AS d
    FROM generate_series(0, v_days - 1) AS i
  ),
  firsts AS (
    SELECT DISTINCT ON (s.user_id, s.settings->>'date')
           s.user_id, s.round_score
    FROM public.scores s
    WHERE s.game = 'daily-training'
      AND s.settings->>'date' IN (SELECT dates.d FROM dates)
    ORDER BY s.user_id, s.settings->>'date', s.created_at ASC
  ),
  per_user AS (
    SELECT f.user_id, round(sum(f.round_score))::int AS score, count(*)::int AS days_played
    FROM firsts f GROUP BY f.user_id
  ),
  ranked AS (
    SELECT rank() OVER (ORDER BY pu.score DESC) AS rnk,
           p.username AS uname, pu.score AS sc, pu.days_played AS dp,
           (pu.user_id = auth.uid()) AS me,
           row_number() OVER (ORDER BY pu.score DESC, pu.days_played DESC, p.username) AS rn
    FROM per_user pu
    JOIN public.profiles p ON p.id = pu.user_id
    WHERE p.username IS NOT NULL AND NOT p.leaderboard_hidden
  )
  SELECT r.rnk, r.uname, r.sc, r.dp, r.me
  FROM ranked r
  WHERE r.rn <= LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200) OR r.me
  ORDER BY r.rn;
END;
$$;

REVOKE ALL ON FUNCTION public.leaderboard_ear_score(int)          FROM public;
REVOKE ALL ON FUNCTION public.leaderboard_daily(text, int, int)   FROM public;
GRANT EXECUTE ON FUNCTION public.leaderboard_ear_score(int)        TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_daily(text, int, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ear_score_weights()               TO anon, authenticated;
