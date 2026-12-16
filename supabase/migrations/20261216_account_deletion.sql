-- ============================================================
-- Account deletion that matches the privacy policy (Dec 16, 2026)
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- When a player deletes their account, delete_user() removes:
--   • their login (auth.users) and profile (username, leaderboard setting)
--   • all their scores and Dynamic levels
--   • their forum replies and reports, and their moderator role
--   • their forum topics. A topic that has other people's replies is
--     blanked to "[deleted]" with no author, so the replies stay readable.
-- Battle rooms aren't linked to accounts, so there's nothing to remove there.
-- ============================================================

-- 1. Forum authors become optional, so a blanked topic (or a reply whose
--    profile was removed some other way) shows as "former member"
--    instead of taking the whole conversation with it.
ALTER TABLE public.forum_threads ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.forum_posts   ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.forum_threads DROP CONSTRAINT IF EXISTS forum_threads_user_id_fkey;
ALTER TABLE public.forum_threads ADD  CONSTRAINT forum_threads_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.forum_posts DROP CONSTRAINT IF EXISTS forum_posts_user_id_fkey;
ALTER TABLE public.forum_posts ADD  CONSTRAINT forum_posts_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2. Moderators can still delete topics/replies that no longer have an author.
CREATE OR REPLACE FUNCTION public.forum_delete(p_kind text, p_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_replies int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in.'; END IF;
  IF p_kind = 'post' THEN
    SELECT user_id INTO v_owner FROM public.forum_posts WHERE id = p_id;
    IF NOT FOUND THEN RETURN; END IF;
    IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.forum_is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
    DELETE FROM public.forum_posts WHERE id = p_id;
  ELSIF p_kind = 'thread' THEN
    SELECT user_id, reply_count INTO v_owner, v_replies FROM public.forum_threads WHERE id = p_id;
    IF NOT FOUND THEN RETURN; END IF;
    IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.forum_is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
    IF v_replies > 0 THEN
      UPDATE public.forum_threads SET deleted = true, title = '[deleted]', body = '[deleted]', pinned = false WHERE id = p_id;
    ELSE
      DELETE FROM public.forum_threads WHERE id = p_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown kind.';
  END IF;
END $$;

-- 3. delete_user(): removes everything listed at the top.
CREATE OR REPLACE FUNCTION public.delete_user()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in.'; END IF;

  -- Forum
  DELETE FROM public.forum_posts WHERE user_id = uid;          -- trigger keeps reply counts right
  UPDATE public.forum_threads
     SET deleted = true, title = '[deleted]', body = '[deleted]', pinned = false, user_id = NULL
   WHERE user_id = uid
     AND EXISTS (SELECT 1 FROM public.forum_posts p WHERE p.thread_id = forum_threads.id);
  DELETE FROM public.forum_threads WHERE user_id = uid;
  DELETE FROM public.forum_reports WHERE reporter_id = uid;
  DELETE FROM public.forum_admins  WHERE user_id = uid;

  -- Old Battle Board / messages tables, if they still exist
  IF to_regclass('public.battle_posts') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.battle_posts WHERE user_id = $1' USING uid;
  END IF;
  IF to_regclass('public.direct_messages') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.direct_messages WHERE sender_id = $1 OR recipient_id = $1' USING uid;
  END IF;

  -- Scores, levels, profile, login
  DELETE FROM public.scores           WHERE user_id = uid;
  DELETE FROM public.dynamic_progress WHERE user_id = uid;
  DELETE FROM public.profiles         WHERE id = uid;
  DELETE FROM auth.users              WHERE id = uid;
END $$;

REVOKE ALL ON FUNCTION public.delete_user() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_user() TO authenticated;
