-- ============================================================
-- Community forum: topics, replies, reports, moderators.
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- Anyone can read. Signed-in players with a username can post.
-- Players can edit their own text; deleting and all moderation go
-- through the SECURITY DEFINER functions below, so counters, pins
-- and locks can't be changed from the browser.
--
-- After running, make yourself a moderator (use your username):
--   INSERT INTO public.forum_admins (user_id)
--   SELECT id FROM public.profiles WHERE username = 'YOUR_USERNAME'
--   ON CONFLICT DO NOTHING;
-- ============================================================

-- ── Tables ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.forum_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.forum_threads (
  id               bigserial   PRIMARY KEY,
  user_id          uuid        NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  category         text        NOT NULL CHECK (category IN ('general','mixing','ear-training','theory','feedback')),
  title            text        NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  body             text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  created_at       timestamptz NOT NULL DEFAULT now(),
  edited_at        timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  reply_count      integer     NOT NULL DEFAULT 0,
  pinned           boolean     NOT NULL DEFAULT false,
  locked           boolean     NOT NULL DEFAULT false,
  deleted          boolean     NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.forum_posts (
  id         bigserial   PRIMARY KEY,
  thread_id  bigint      NOT NULL REFERENCES public.forum_threads(id) ON DELETE CASCADE,
  user_id    uuid        NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  body       text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);

CREATE TABLE IF NOT EXISTS public.forum_reports (
  id          bigserial   PRIMARY KEY,
  reporter_id uuid        NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  thread_id   bigint      REFERENCES public.forum_threads(id) ON DELETE CASCADE,
  post_id     bigint      REFERENCES public.forum_posts(id)   ON DELETE CASCADE,
  reason      text        NOT NULL DEFAULT '' CHECK (char_length(reason) <= 500),
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved    boolean     NOT NULL DEFAULT false,
  CHECK ((thread_id IS NOT NULL) <> (post_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_forum_threads_list  ON public.forum_threads (pinned DESC, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_threads_cat   ON public.forum_threads (category, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_threads_user  ON public.forum_threads (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_posts_thread  ON public.forum_posts (thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_forum_posts_user    ON public.forum_posts (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_forum_reports_once ON public.forum_reports (reporter_id, COALESCE(thread_id, 0), COALESCE(post_id, 0));

-- ── Helpers ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.forum_is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.forum_admins WHERE user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.forum_has_username()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND username IS NOT NULL AND btrim(username) <> '');
$$;

-- ── Triggers: rate limits, edit stamps, reply counters ──────
CREATE OR REPLACE FUNCTION public.forum_before_thread_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.forum_threads
      WHERE user_id = NEW.user_id AND created_at > now() - interval '10 minutes') >= 3 THEN
    RAISE EXCEPTION 'You''re posting new topics too quickly. Try again in a few minutes.' USING ERRCODE = 'P0001';
  END IF;
  NEW.title := btrim(NEW.title);
  NEW.created_at := now(); NEW.last_activity_at := now(); NEW.edited_at := NULL;
  NEW.reply_count := 0; NEW.deleted := false;
  IF NOT public.forum_is_admin() THEN NEW.pinned := false; NEW.locked := false; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.forum_before_post_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.forum_posts
      WHERE user_id = NEW.user_id AND created_at > now() - interval '5 minutes') >= 10 THEN
    RAISE EXCEPTION 'You''re replying too quickly. Try again in a few minutes.' USING ERRCODE = 'P0001';
  END IF;
  NEW.created_at := now(); NEW.edited_at := NULL;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.forum_before_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.body IS DISTINCT FROM OLD.body
     OR (TG_TABLE_NAME = 'forum_threads' AND (NEW.title IS DISTINCT FROM OLD.title OR NEW.category IS DISTINCT FROM OLD.category)) THEN
    NEW.edited_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.forum_after_post_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.forum_threads
       SET reply_count = reply_count + 1, last_activity_at = NEW.created_at
     WHERE id = NEW.thread_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.forum_threads
       SET reply_count = GREATEST(reply_count - 1, 0)
     WHERE id = OLD.thread_id;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS forum_threads_bi ON public.forum_threads;
CREATE TRIGGER forum_threads_bi BEFORE INSERT ON public.forum_threads FOR EACH ROW EXECUTE FUNCTION public.forum_before_thread_insert();
DROP TRIGGER IF EXISTS forum_threads_bu ON public.forum_threads;
CREATE TRIGGER forum_threads_bu BEFORE UPDATE ON public.forum_threads FOR EACH ROW EXECUTE FUNCTION public.forum_before_update();
DROP TRIGGER IF EXISTS forum_posts_bi ON public.forum_posts;
CREATE TRIGGER forum_posts_bi BEFORE INSERT ON public.forum_posts FOR EACH ROW EXECUTE FUNCTION public.forum_before_post_insert();
DROP TRIGGER IF EXISTS forum_posts_bu ON public.forum_posts;
CREATE TRIGGER forum_posts_bu BEFORE UPDATE ON public.forum_posts FOR EACH ROW EXECUTE FUNCTION public.forum_before_update();
DROP TRIGGER IF EXISTS forum_posts_ai ON public.forum_posts;
CREATE TRIGGER forum_posts_ai AFTER INSERT OR DELETE ON public.forum_posts FOR EACH ROW EXECUTE FUNCTION public.forum_after_post_change();

-- ── Row level security ───────────────────────────────────────
ALTER TABLE public.forum_admins  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_posts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "forum_threads: read"        ON public.forum_threads;
DROP POLICY IF EXISTS "forum_threads: insert own"  ON public.forum_threads;
DROP POLICY IF EXISTS "forum_threads: update own"  ON public.forum_threads;
DROP POLICY IF EXISTS "forum_posts: read"          ON public.forum_posts;
DROP POLICY IF EXISTS "forum_posts: insert own"    ON public.forum_posts;
DROP POLICY IF EXISTS "forum_posts: update own"    ON public.forum_posts;
DROP POLICY IF EXISTS "forum_reports: insert own"  ON public.forum_reports;
DROP POLICY IF EXISTS "forum_reports: admin read"  ON public.forum_reports;
DROP POLICY IF EXISTS "forum_admins: admin read"   ON public.forum_admins;

CREATE POLICY "forum_threads: read" ON public.forum_threads FOR SELECT USING (true);
CREATE POLICY "forum_threads: insert own" ON public.forum_threads FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id AND public.forum_has_username());
CREATE POLICY "forum_threads: update own" ON public.forum_threads FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id AND NOT deleted AND NOT locked)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "forum_posts: read" ON public.forum_posts FOR SELECT USING (true);
CREATE POLICY "forum_posts: insert own" ON public.forum_posts FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id AND public.forum_has_username()
    AND EXISTS (SELECT 1 FROM public.forum_threads t WHERE t.id = thread_id AND NOT t.locked AND NOT t.deleted)
  );
CREATE POLICY "forum_posts: update own" ON public.forum_posts FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id AND NOT EXISTS (SELECT 1 FROM public.forum_threads t WHERE t.id = thread_id AND t.locked))
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "forum_reports: insert own" ON public.forum_reports FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = reporter_id);
CREATE POLICY "forum_reports: admin read" ON public.forum_reports FOR SELECT TO authenticated
  USING (public.forum_is_admin());
CREATE POLICY "forum_admins: admin read" ON public.forum_admins FOR SELECT TO authenticated
  USING (public.forum_is_admin());

-- Column-level grants: players may only change their own text.
REVOKE ALL ON public.forum_threads, public.forum_posts, public.forum_reports, public.forum_admins FROM anon, authenticated;
GRANT SELECT ON public.forum_threads, public.forum_posts TO anon, authenticated;
GRANT INSERT (category, title, body) ON public.forum_threads TO authenticated;
GRANT UPDATE (category, title, body) ON public.forum_threads TO authenticated;
GRANT INSERT (thread_id, body) ON public.forum_posts TO authenticated;
GRANT UPDATE (body) ON public.forum_posts TO authenticated;
GRANT INSERT (thread_id, post_id, reason) ON public.forum_reports TO authenticated;
GRANT SELECT ON public.forum_reports, public.forum_admins TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.forum_threads_id_seq, public.forum_posts_id_seq, public.forum_reports_id_seq TO authenticated;

-- ── Delete (own or moderator) ────────────────────────────────
-- A topic with replies keeps its replies: it's blanked and marked deleted.
CREATE OR REPLACE FUNCTION public.forum_delete(p_kind text, p_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_replies int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in.'; END IF;
  IF p_kind = 'post' THEN
    SELECT user_id INTO v_owner FROM public.forum_posts WHERE id = p_id;
    IF v_owner IS NULL THEN RETURN; END IF;
    IF v_owner <> auth.uid() AND NOT public.forum_is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
    DELETE FROM public.forum_posts WHERE id = p_id;
  ELSIF p_kind = 'thread' THEN
    SELECT user_id, reply_count INTO v_owner, v_replies FROM public.forum_threads WHERE id = p_id;
    IF v_owner IS NULL THEN RETURN; END IF;
    IF v_owner <> auth.uid() AND NOT public.forum_is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
    IF v_replies > 0 THEN
      UPDATE public.forum_threads SET deleted = true, title = '[deleted]', body = '[deleted]', pinned = false WHERE id = p_id;
    ELSE
      DELETE FROM public.forum_threads WHERE id = p_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown kind.';
  END IF;
END $$;

-- ── Moderation: pin / unpin / lock / unlock / resolve report ─
CREATE OR REPLACE FUNCTION public.forum_moderate(p_action text, p_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.forum_is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  CASE p_action
    WHEN 'pin'     THEN UPDATE public.forum_threads SET pinned = true  WHERE id = p_id;
    WHEN 'unpin'   THEN UPDATE public.forum_threads SET pinned = false WHERE id = p_id;
    WHEN 'lock'    THEN UPDATE public.forum_threads SET locked = true  WHERE id = p_id;
    WHEN 'unlock'  THEN UPDATE public.forum_threads SET locked = false WHERE id = p_id;
    WHEN 'resolve' THEN UPDATE public.forum_reports SET resolved = true WHERE id = p_id;
    ELSE RAISE EXCEPTION 'Unknown action.';
  END CASE;
END $$;

REVOKE ALL ON FUNCTION public.forum_delete(text, bigint), public.forum_moderate(text, bigint) FROM public;
GRANT EXECUTE ON FUNCTION public.forum_delete(text, bigint), public.forum_moderate(text, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.forum_is_admin(), public.forum_has_username() TO anon, authenticated;
