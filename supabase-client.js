// supabase-client.js — shared SonicSandbox auth + score client
// Games: import with <script src="../supabase-client.js"></script>
// Landing page: import with <script src="./supabase-client.js"></script>

const SUPABASE_URL = 'https://aolaxmmrmvovbzumlybe.supabase.co';
const SUPABASE_KEY = 'sb_publishable_C36QQ0xF6HUcnGVliS4dnw_eRc0VKfb';
const SS_AUTH_STORAGE_KEY = 'sb-aolaxmmrmvovbzumlybe-auth-token';
const SS_PROFILE_KEY      = 'ss:profile';

// ONE Supabase client per page. supabase-client.js, multiplayer.js and chat.js
// all share it via window.__ssSupabase. Several clients on one page each try to
// refresh the same refresh token, which can invalidate the session and
// make users look (or actually get) signed out.
const _sb = window.__ssSupabase || (window.__ssSupabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  realtime: { params: { eventsPerSecond: 10 } },
}));

let _currentUser = null;
let _profileCache = null;   // { id, data } for the current page load
let _authResolved = false;      // true once we've dispatched the first auth state
let _lastDispatchedId;          // undefined = never dispatched; null = signed out
let _authReadyResolve;
const _authReadyPromise = new Promise(r => { _authReadyResolve = r; });  // resolves with the first auth state

function _hasStoredSession() {
  try { return !!localStorage.getItem(SS_AUTH_STORAGE_KEY); } catch { return false; }
}
function _readCachedProfile() {
  try { return JSON.parse(localStorage.getItem(SS_PROFILE_KEY) || 'null'); } catch { return null; }
}
function _writeCachedProfile(p) {
  try { p ? localStorage.setItem(SS_PROFILE_KEY, JSON.stringify(p)) : localStorage.removeItem(SS_PROFILE_KEY); } catch {}
}

// Dispatch ss:authchange as a macrotask (so every page's inline listeners are
// attached first) and only when the signed-in user actually changes. Token
// refreshes no longer re-trigger page handlers (which used to re-fetch stats).
function _dispatchAuth(user, evt) {
  const id = user?.id ?? null;
  const changed = id !== _lastDispatchedId;
  _lastDispatchedId = id;
  _authResolved = true;
  _authReadyResolve(user ?? null);
  if (!user) _profileCache = null;
  const fire = () => {
    if (changed) document.dispatchEvent(new CustomEvent('ss:authchange', { detail: user }));
    if (evt === 'PASSWORD_RECOVERY') {
      document.dispatchEvent(new CustomEvent('ss:passwordrecovery', { detail: user }));
    }
  };
  // Wait until the page's inline scripts have run (they attach the listeners).
  // A plain setTimeout(0) could fire between two <script> tags while the page
  // was still parsing, so a signed-out visitor's event was sometimes missed.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(fire, 0), { once: true });
  } else {
    setTimeout(fire, 0);
  }
}

// If Supabase reports "no session" while a session is still saved in this
// browser, it's usually a transient hiccup (a token refresh in flight, a brief
// network error, or a storage lock held by another tab). Re-check a few times
// before telling the page the user is signed out.
async function _confirmSignedOut() {
  for (const wait of [300, 900, 2000]) {
    if (!_hasStoredSession()) return null;
    await new Promise(r => setTimeout(r, wait));
    try {
      const { data: { session } } = await _sb.auth.getSession();
      if (session?.user) return session.user;
    } catch {}
  }
  return null;
}

_sb.auth.onAuthStateChange((evt, session) => {
  const user = session?.user ?? null;
  if (user) {
    _currentUser = user;
    _dispatchAuth(user, evt);
    return;
  }
  if (evt === 'SIGNED_OUT') {
    _currentUser = null;
    _writeCachedProfile(null);
    _dispatchAuth(null, evt);
    return;
  }
  // INITIAL_SESSION (or other event) with no session: double-check first.
  _confirmSignedOut().then(u => {
    _currentUser = u;
    if (!u) _writeCachedProfile(null);
    _dispatchAuth(u, evt);
  });
});

// Safety net: if no auth event has resolved after a few seconds, ask directly.
setTimeout(async () => {
  if (_authResolved) return;
  try {
    const { data: { session } } = await _sb.auth.getSession();
    const u = session?.user ?? await _confirmSignedOut();
    if (!_authResolved) { _currentUser = u; _dispatchAuth(u, 'INITIAL_SESSION'); }
  } catch {}
}, 4000);

// Instant paint: if this browser has a saved session and a cached username,
// show it in the nav right away instead of flashing "Sign in" while auth
// initializes. The page's own ss:authchange handler takes over afterwards.
(function _paintCachedAuth() {
  const cached = _readCachedProfile();
  if (!cached?.username || !_hasStoredSession()) return;
  const paint = () => {
    if (_authResolved) return;
    const area = document.getElementById('authArea') || document.getElementById('navAuthArea');
    if (!area) return;
    const href = location.pathname === '/' ? './account/' : '/account/';
    area.innerHTML = `<div class="user-pill"><a class="set-username-link" href="${href}">@${String(cached.username).replace(/[<>&"]/g, '')}</a></div>`;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint);
  else paint();
})();

// Fetch every row of a query, 1000 at a time (PostgREST caps responses at 1000
// rows, so a single select silently drops older rounds).
async function _fetchAll(buildQuery, pageSize = 1000) {
  const out = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) { console.warn('[SonicSandbox] query failed:', error.message); break; }
    out.push(...data);
    if (data.length < pageSize) break;
  }
  return out;
}

window.SonicSandbox = {

  // Shared Supabase client (used by the stats page reset button, etc.)
  client: _sb,

  getUser() {
    return _currentUser;
  },

  // Resolves once the first auth state is known (the user, or null if signed out)
  authReady() {
    return _authResolved ? Promise.resolve(_currentUser) : _authReadyPromise;
  },

  // ── Dynamic mode progress (table dynamic_progress, one row per user + game) ──
  async getDynamicProgress(game) {
    if (!_currentUser) return null;
    const { data, error } = await _sb.from('dynamic_progress')
      .select('level,best,rounds,updated_at')
      .eq('user_id', _currentUser.id).eq('game', game)
      .maybeSingle();
    // Throw on failure so callers can tell "no saved progress" (null) from "couldn't load"
    if (error) { console.warn('[SonicSandbox] dynamic progress load failed:', error.message); throw error; }
    return data;
  },

  // ── Community leaderboards (SQL functions in 20261216_leaderboards.sql) ──
  // kind: 'ear' → overall Ear Score; 'daily' → Daily Training for `date`
  // (YYYY-MM-DD, the player's local plan date) over `days` days ending then.
  // Works signed out (anon); signed in, the caller's own row is flagged is_me.
  async getLeaderboard(kind, { date = null, days = 1, limit = 50 } = {}) {
    const { data, error } = kind === 'daily'
      ? await _sb.rpc('leaderboard_daily', { p_date: date, p_days: days, p_limit: limit })
      : await _sb.rpc('leaderboard_ear_score', { p_limit: limit });
    if (error) { console.warn('[SonicSandbox] leaderboard load failed:', error.message); throw error; }
    return data || [];
  },

  // Show or hide the signed-in player on every leaderboard
  async setLeaderboardHidden(hidden) {
    if (!_currentUser) return { error: { message: 'Not signed in.' } };
    const { error } = await _sb.from('profiles')
      .update({ leaderboard_hidden: !!hidden }).eq('id', _currentUser.id);
    if (!error) _profileCache = null;
    return { error };
  },

  // Every game's row for the signed-in player (for the Ear Score / skill profile)
  async getAllDynamicProgress() {
    if (!_currentUser) return [];
    const { data, error } = await _sb.from('dynamic_progress')
      .select('game,level,best,rounds,updated_at')
      .eq('user_id', _currentUser.id);
    if (error) { console.warn('[SonicSandbox] dynamic progress load failed:', error.message); throw error; }
    return data || [];
  },

  async saveDynamicProgress(game, { level, best, rounds, updated }) {
    if (!_currentUser) return;
    const { error } = await _sb.from('dynamic_progress').upsert({
      user_id: _currentUser.id, game, level, best, rounds,
      updated_at: new Date(updated || Date.now()).toISOString(),
    }, { onConflict: 'user_id,game' });
    if (error) console.warn('[SonicSandbox] dynamic progress save failed:', error.message);
  },

  async getSession() {
    const { data: { session } } = await _sb.auth.getSession();
    return session;
  },

  async signUp(email, password) {
    const { data, error } = await _sb.auth.signUp({ email, password });
    return { data, error };
  },

  async signIn(email, password) {
    const { data, error } = await _sb.auth.signInWithPassword({ email, password });
    return { data, error };
  },

  async signOut() {
    return _sb.auth.signOut();
  },

  async signInWithProvider(provider) {
    const { data, error } = await _sb.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    });
    return { data, error };
  },

  // Call this at the end of each round in a game
  // game:       string slug e.g. 'eq-match', 'compressor', 'freq-quiz'
  // correct:    boolean
  // rawScore:   unweighted base score (0–100; binary games send 100 or 0) — stored in raw_score
  // settings:   the settings object the game passes to ScoringEngine — stored in settings
  // roundScore: weighted score — stored in round_score. When rawScore + settings are
  //             given, it is always computed here as rawScore × rawMultiplier, so the
  //             in-game weighted-scoring toggle never changes what is saved.
  //
  // Scores are validated and saved server-side via the save-score Edge Function.
  // The Edge Function verifies the JWT, checks score ranges, enforces rate limits,
  // and inserts using the service role key (so client INSERT is blocked by RLS).
  async saveScore({ game, correct, roundScore = null, rawScore = null, settings = null }) {
    if (rawScore !== null && settings && window.ScoringEngine) {
      roundScore = Math.round(rawScore * ScoringEngine.rawMultiplier(game, settings));
      settings = { ...settings, v: ScoringEngine.VERSION };  // which scoring version produced round_score
    }
    // Let page features (e.g. share cards) count rounds, signed in or not.
    try { document.dispatchEvent(new CustomEvent('ss:round', { detail: { game, correct, roundScore, rawScore } })); } catch {}
    // Returns { ok, status?, error? } so callers that must not lose a save
    // (Daily Training's session total) can retry; most games ignore it.
    if (!_currentUser) return { ok: false, error: 'signed-out' }; // not logged in — skip silently

    const { data: { session } } = await _sb.auth.getSession();
    if (!session) return { ok: false, error: 'signed-out' };

    const body = { game, correct, roundScore, rawScore, settings };

    try {
      const res = await fetch(
        `${SUPABASE_URL}/functions/v1/save-score`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(body),
        }
      );
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: res.statusText }));
        console.warn('[SonicSandbox] score save failed:', error);
        return { ok: false, status: res.status, error };
      }
      return { ok: true };
    } catch (err) {
      console.warn('[SonicSandbox] score save network error:', err);
      return { ok: false, error: 'network' };
    }
  },

  // Fetch score history for the current user, optionally filtered by game.
  // columns: pass only what you need (e.g. 'game,correct,round_score,created_at')
  // to keep the download small. Fetches all rows, not just the first 1000.
  async getScores(game = null, { columns = '*' } = {}) {
    if (!_currentUser) return [];
    const uid = _currentUser.id;
    return _fetchAll(() => {
      let q = _sb.from('scores').select(columns).eq('user_id', uid)
        .order('created_at', { ascending: false });
      if (game) q = q.eq('game', game);
      return q;
    });
  },

  // Summary: total rounds + accuracy per game (or across all games).
  // Uses two COUNT queries instead of downloading every row.
  async getStats(game = null) {
    if (!_currentUser) return { total: 0, correct: 0, accuracy: null };
    const base = () => {
      let q = _sb.from('scores').select('id', { count: 'exact', head: true }).eq('user_id', _currentUser.id);
      if (game) q = q.eq('game', game);
      return q;
    };
    const [all, right] = await Promise.all([base(), base().eq('correct', true)]);
    const total = all.count ?? 0, correct = right.count ?? 0;
    if (!total) return { total: 0, correct: 0, accuracy: null };
    return { total, correct, accuracy: Math.round((correct / total) * 100) };
  },

  // Fetch the current user's profile row (includes username).
  // Returns a cached copy instantly when available and refreshes it in the
  // background, so the nav shows @username without waiting on the network.
  async getProfile() {
    if (!_currentUser) return null;
    const uid = _currentUser.id;
    if (_profileCache?.id === uid) return _profileCache.data;

    const fetchFresh = async () => {
      const { data, error } = await _sb.from('profiles').select('*').eq('id', uid).maybeSingle();
      if (error) return _profileCache?.data ?? null;
      _profileCache = { id: uid, data };
      _writeCachedProfile(data?.username ? { id: uid, username: data.username } : null);
      return data;
    };

    const cached = _readCachedProfile();
    if (cached?.id === uid) {
      _profileCache = { id: uid, data: { id: uid, username: cached.username } };
      fetchFresh();                       // refresh in the background
      return _profileCache.data;
    }
    return fetchFresh();
  },

  // Create or update the username for the current user
  async setUsername(username) {
    if (!_currentUser) return { error: { message: 'Not signed in.' } };
    const { error } = await _sb
      .from('profiles')
      .upsert({ id: _currentUser.id, username: username.trim() });
    if (!error) {
      _profileCache = null;
      _writeCachedProfile({ id: _currentUser.id, username: username.trim() });
    }
    return { error };
  },

  // Returns true if the username is already taken (case-insensitive).
  // Pass excludeSelf=true when editing so your own name doesn't register as taken.
  // Requires a Supabase RLS SELECT policy that allows reading any profile row
  // (needed for leaderboards too). Add in Supabase SQL Editor:
  //   CREATE POLICY "Anyone can read profiles"
  //   ON profiles FOR SELECT USING (true);
  async isUsernameTaken(username, excludeSelf = false) {
    let q = _sb
      .from('profiles')
      .select('id')
      .ilike('username', username.trim());
    if (excludeSelf && _currentUser) q = q.neq('id', _currentUser.id);
    const { data } = await q.maybeSingle();
    return !!data;
  },

  // Send a password-reset email. The link redirects to /account/ where the
  // ss:passwordrecovery event is caught and a set-new-password form is shown.
  async resetPasswordForEmail(email) {
    const redirectTo = window.location.origin + '/account/';
    const { error } = await _sb.auth.resetPasswordForEmail(email, { redirectTo });
    return { error };
  },

  // Update the current user's password (call after PASSWORD_RECOVERY event).
  async updatePassword(newPassword) {
    const { error } = await _sb.auth.updateUser({ password: newPassword });
    return { error };
  },

  // Dashboard stats: today's rounds, this-week rounds, day streak.
  // Queries only created_at from the last 90 days for efficiency.
  async getDashboardStats() {
    if (!_currentUser) return null;
    const since = new Date();
    since.setDate(since.getDate() - 90);
    const { data, error } = await _sb
      .from('scores')
      .select('created_at')
      .eq('user_id', _currentUser.id)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false });
    if (error || !data) return { today: 0, week: 0, streak: 0 };

    const toLocal = d => new Date(d).toLocaleDateString('en-CA'); // YYYY-MM-DD
    const todayStr = toLocal(new Date());
    const weekAgo  = new Date(Date.now() - 7 * 86400000);
    let today = 0, week = 0;
    const daySet = new Set();
    for (const s of data) {
      const d = new Date(s.created_at);
      const ds = toLocal(d);
      if (ds === todayStr) today++;
      if (d >= weekAgo) week++;
      daySet.add(ds);
    }
    // Streak: consecutive days ending today (or yesterday if nothing yet today)
    let streak = 0;
    const check = new Date();
    if (!daySet.has(todayStr)) check.setDate(check.getDate() - 1);
    while (daySet.has(toLocal(check))) {
      streak++;
      check.setDate(check.getDate() - 1);
    }
    return { today, week, streak };
  },

  // Delete the current user's account and all associated data.
  // Uses the `delete_user` SQL function from
  // supabase/migrations/20261216_account_deletion.sql (login, profile, scores,
  // Dynamic levels, forum content and reports). Also clears this browser's caches.
  async deleteAccount() {
    const uid = _currentUser?.id;
    if (!_currentUser) return { error: { message: 'Not signed in.' } };
    const { error } = await _sb.rpc('delete_user');
    if (error) {
      console.warn('[SonicSandbox] deleteAccount failed:', error.message);
      return { error };
    }
    try {
      if (uid) localStorage.removeItem('ss:stats-cache:' + uid);
      if (localStorage.getItem('ss:stats-last-uid') === uid) localStorage.removeItem('ss:stats-last-uid');
    } catch {}
    await _sb.auth.signOut();
    return { error: null };
  },
};
