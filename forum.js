/*
 * SonicSandbox — Community forum
 * ==============================
 * Lives in the Forum tab of /community/. Routes (URL hash):
 *   #forum               topic list (all categories)
 *   #forum/c/<category>  topic list for one category
 *   #forum/<id>          one topic with its replies
 *   #forum/reports       open reports (moderators only)
 *
 * Tables, security rules, rate limits and moderation functions are in
 * supabase/migrations/20261216_forum.sql. Anyone can read; posting needs a
 * signed-in account with a username. All user text is escaped before it is
 * shown; plain http(s) links are made clickable (nofollow).
 */
(function () {
  'use strict';

  const CATEGORIES = [
    { id: 'general',      name: 'General',             color: '#efc06a' },
    { id: 'mixing',       name: 'Mixing & Production', color: '#eca784' },
    { id: 'ear-training', name: 'Ear Training',        color: '#7fc6c4' },
    { id: 'theory',       name: 'Music Theory',        color: '#eca08b' },
    { id: 'feedback',     name: 'Site Feedback',       color: '#b4a8dc' },
  ];
  const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));
  const PAGE = 25;
  const THREAD_COLS = 'id,user_id,category,title,body,created_at,edited_at,last_activity_at,reply_count,pinned,locked,deleted,author:profiles(username)';
  const LIST_COLS   = 'id,category,title,created_at,last_activity_at,reply_count,pinned,locked,deleted,author:profiles(username)';

  const root = document.getElementById('forumRoot');
  if (!root) return;
  const sb = () => window.SonicSandbox && SonicSandbox.client;
  const me = { user: null, username: null, admin: false, ready: false };

  // ── Helpers ──────────────────────────────────────────────────────────
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function richText(s) {
    return esc(s).replace(/https?:\/\/[^\s<]+/g, url => {
      const m = url.match(/[.,!?;:)\]]+$/); const tail = m ? m[0] : '';
      const href = tail ? url.slice(0, -tail.length) : url;
      return `<a href="${href}" target="_blank" rel="nofollow ugc noopener noreferrer">${href}</a>${tail}`;
    });
  }
  function ago(ts) {
    const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = s / 60, h = m / 60, d = h / 24;
    if (m < 60) return Math.floor(m) + 'm ago';
    if (h < 24) return Math.floor(h) + 'h ago';
    if (d < 7) return Math.floor(d) + 'd ago';
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
  }
  const name = row => (row && row.author && row.author.username) ? '@' + esc(row.author.username) : '<span class="fm-muted">former member</span>';
  const chip = id => { const c = CAT[id]; return c ? `<a class="fm-chip" href="#forum/c/${c.id}" style="--c:${c.color}">${esc(c.name)}</a>` : ''; };
  const ICON_PIN  = '<svg class="fm-ico" viewBox="0 0 16 16" aria-label="Pinned"><path d="M9.8 1.5 14.5 6.2l-1.4.6-2.6 2.6.3 3.1-1.3 1.3-2.6-2.6-3.6 3.6-.7-.7 3.6-3.6L3.6 7.9l1.3-1.3 3.1.3 2.6-2.6z" fill="currentColor"/></svg>';
  const ICON_LOCK = '<svg class="fm-ico" viewBox="0 0 16 16" aria-label="Locked"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.5 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg>';
  function friendlyError(e) {
    const msg = (e && (e.message || e.error_description)) || '';
    if (/too quickly/i.test(msg)) return msg;
    if (/row-level security/i.test(msg)) return 'That isn’t allowed here (the topic may be locked).';
    if (/check constraint/i.test(msg)) return 'Please check the length of your title and message.';
    if (/duplicate key/i.test(msg)) return 'You’ve already reported this.';
    return 'Something went wrong. Please try again.';
  }
  function toast(text) {
    let t = document.getElementById('fmToast');
    if (!t) { t = document.createElement('div'); t.id = 'fmToast'; t.className = 'fm-toast'; document.body.appendChild(t); }
    t.textContent = text; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // Who can post? Returns HTML for a notice, or '' if the player can post.
  function postGate(what) {
    if (!me.user) return `<div class="fm-gate">Sign in to ${what}. <a href="/?signin=1&amp;next=/community/">Sign in</a> or <a href="/?signup=1&amp;next=/community/">create a free account</a>.</div>`;
    if (!me.username) return `<div class="fm-gate">Set a username to ${what}. <a href="/account/">Set username</a></div>`;
    return '';
  }

  // ── Router ───────────────────────────────────────────────────────────
  function route() {
    const h = location.hash;
    if (!h.startsWith('#forum')) return;
    const rest = h.slice('#forum'.length).replace(/^\//, '');
    if (rest === 'reports') return renderReports();
    if (/^\d+$/.test(rest)) return renderThread(Number(rest));
    const m = rest.match(/^c\/([a-z-]+)$/);
    return renderList(m && CAT[m[1]] ? m[1] : null);
  }
  window.addEventListener('hashchange', route);

  // ── Topic list ───────────────────────────────────────────────────────
  let listState = { cat: null, rows: [], done: false };
  async function renderList(cat) {
    listState = { cat, rows: [], done: false };
    root.innerHTML = `
      <div class="fm-bar">
        <div class="fm-cats">
          <a class="fm-cat${cat ? '' : ' active'}" href="#forum">All</a>
          ${CATEGORIES.map(c => `<a class="fm-cat${cat === c.id ? ' active' : ''}" href="#forum/c/${c.id}">${esc(c.name)}</a>`).join('')}
        </div>
        <div class="fm-bar-right">
          ${me.admin ? '<a class="fm-link" href="#forum/reports" id="fmReportsLink">Reports</a>' : ''}
          <button class="fm-btn" id="fmNew">New topic</button>
        </div>
      </div>
      <div id="fmComposer"></div>
      <div class="fm-list" id="fmList"><div class="fm-state">Loading…</div></div>
      <div class="fm-more-wrap"><button class="fm-more" id="fmMore" hidden>Load more</button></div>`;
    document.getElementById('fmNew').addEventListener('click', () => openComposer(cat));
    document.getElementById('fmMore').addEventListener('click', loadMore);
    if (me.admin) countReports();
    await loadMore();
  }

  async function loadMore() {
    const listEl = document.getElementById('fmList'); if (!listEl) return;
    const st = listState, from = st.rows.length;
    let q = sb().from('forum_threads').select(LIST_COLS)
      .order('pinned', { ascending: false }).order('last_activity_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (st.cat) q = q.eq('category', st.cat);
    const { data, error } = await q;
    if (st !== listState) return;                      // navigated away
    if (error) { listEl.innerHTML = '<div class="fm-state">Couldn’t load the forum. Please try again in a moment.</div>'; return; }
    st.rows = st.rows.concat(data || []);
    st.done = (data || []).length < PAGE;
    if (!st.rows.length) {
      listEl.innerHTML = `<div class="fm-state">No topics ${st.cat ? 'in ' + esc(CAT[st.cat].name) + ' ' : ''}yet. Start the first one.</div>`;
    } else {
      listEl.innerHTML = st.rows.map(t => `
        <a class="fm-row${t.deleted ? ' deleted' : ''}" href="#forum/${t.id}">
          <div class="fm-row-main">
            <div class="fm-row-title">${t.pinned ? ICON_PIN : ''}${t.locked ? ICON_LOCK : ''}${esc(t.title)}</div>
            <div class="fm-row-meta">${t.deleted ? '' : name(t) + ' · '}${ago(t.created_at)}</div>
          </div>
          <div class="fm-row-cat">${CAT[t.category] ? `<span class="fm-chip" style="--c:${CAT[t.category].color}">${esc(CAT[t.category].name)}</span>` : ''}</div>
          <div class="fm-row-stats"><b>${t.reply_count}</b><span>${t.reply_count === 1 ? 'reply' : 'replies'}</span></div>
          <div class="fm-row-last">${ago(t.last_activity_at)}</div>
        </a>`).join('');
    }
    const more = document.getElementById('fmMore'); if (more) more.hidden = st.done;
  }

  function openComposer(cat) {
    const box = document.getElementById('fmComposer'); if (!box) return;
    const gate = postGate('start a topic');
    if (gate) { box.innerHTML = gate; return; }
    if (box.firstElementChild && box.firstElementChild.classList.contains('fm-compose')) { box.querySelector('input').focus(); return; }
    box.innerHTML = `
      <form class="fm-compose" id="fmNewForm">
        <div class="fm-compose-row">
          <select id="fmNewCat" aria-label="Category">
            ${CATEGORIES.map(c => `<option value="${c.id}"${(cat || 'general') === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
          <input id="fmNewTitle" type="text" maxlength="120" placeholder="Title" required>
        </div>
        <textarea id="fmNewBody" rows="6" maxlength="5000" placeholder="What's on your mind? Links to SoundCloud, YouTube and so on are fine." required></textarea>
        <div class="fm-compose-foot">
          <span class="fm-hint">Be kind and stay on topic. Posts can be reported.</span>
          <span class="fm-err" id="fmNewErr"></span>
          <button type="button" class="fm-btn ghost" id="fmNewCancel">Cancel</button>
          <button type="submit" class="fm-btn">Post topic</button>
        </div>
      </form>`;
    document.getElementById('fmNewTitle').focus();
    document.getElementById('fmNewCancel').addEventListener('click', () => { box.innerHTML = ''; });
    document.getElementById('fmNewForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]'), err = document.getElementById('fmNewErr');
      const title = document.getElementById('fmNewTitle').value.trim();
      const body = document.getElementById('fmNewBody').value.trim();
      if (title.length < 3) { err.textContent = 'Title needs at least 3 characters.'; return; }
      if (!body) { err.textContent = 'Write a message.'; return; }
      btn.disabled = true; err.textContent = '';
      const { data, error } = await sb().from('forum_threads')
        .insert({ category: document.getElementById('fmNewCat').value, title, body }).select('id').single();
      btn.disabled = false;
      if (error) { err.textContent = friendlyError(error); return; }
      try { window.umami && umami.track('forum-topic'); } catch (x) {}
      location.hash = '#forum/' + data.id;
    });
  }

  // ── One topic ────────────────────────────────────────────────────────
  let threadState = null;
  async function renderThread(id) {
    const st = threadState = { id };
    root.innerHTML = '<a class="fm-back" href="#forum">← All topics</a><div class="fm-state">Loading…</div>';
    const [t, p] = await Promise.all([
      sb().from('forum_threads').select(THREAD_COLS).eq('id', id).maybeSingle(),
      sb().from('forum_posts').select('id,user_id,body,created_at,edited_at,author:profiles(username)').eq('thread_id', id).order('created_at', { ascending: true }),
    ]);
    if (st !== threadState) return;
    if (t.error || p.error) { root.innerHTML = '<a class="fm-back" href="#forum">← All topics</a><div class="fm-state">Couldn’t load this topic. Please try again.</div>'; return; }
    if (!t.data) { root.innerHTML = '<a class="fm-back" href="#forum">← All topics</a><div class="fm-state">This topic doesn’t exist or was deleted.</div>'; return; }
    st.thread = t.data; st.posts = p.data || [];
    paintThread();
  }

  function actions(kind, row) {
    const own = me.user && row.user_id === me.user.id;
    const a = [];
    if (kind === 'thread' && row.deleted) return '';
    const locked = threadState && threadState.thread && threadState.thread.locked;
    if (own && !locked) a.push(`<button class="fm-act" data-act="edit" data-kind="${kind}" data-id="${row.id}">Edit</button>`);
    if (own || me.admin) a.push(`<button class="fm-act" data-act="delete" data-kind="${kind}" data-id="${row.id}">Delete</button>`);
    if (me.user && !own) a.push(`<button class="fm-act" data-act="report" data-kind="${kind}" data-id="${row.id}">Report</button>`);
    if (kind === 'thread' && me.admin) {
      a.push(`<button class="fm-act mod" data-act="${row.pinned ? 'unpin' : 'pin'}" data-id="${row.id}">${row.pinned ? 'Unpin' : 'Pin'}</button>`);
      a.push(`<button class="fm-act mod" data-act="${row.locked ? 'unlock' : 'lock'}" data-id="${row.id}">${row.locked ? 'Unlock' : 'Lock'}</button>`);
    }
    return a.length ? `<div class="fm-acts">${a.join('')}</div>` : '';
  }

  function paintThread() {
    const st = threadState, t = st.thread;
    const edited = r => r.edited_at ? ' · edited' : '';
    let html = `<a class="fm-back" href="#forum${CAT[t.category] ? '/c/' + t.category : ''}">← ${CAT[t.category] ? esc(CAT[t.category].name) : 'All topics'}</a>
      <article class="fm-topic" id="fm-thread-${t.id}">
        <div class="fm-topic-head">${chip(t.category)}${t.pinned ? '<span class="fm-flag">' + ICON_PIN + 'Pinned</span>' : ''}${t.locked ? '<span class="fm-flag">' + ICON_LOCK + 'Locked</span>' : ''}</div>
        <h2 class="fm-topic-title">${esc(t.title)}</h2>
        <div class="fm-meta">${t.deleted ? '' : name(t) + ' · '}${ago(t.created_at)}${edited(t)}</div>
        <div class="fm-body" data-body>${t.deleted ? '<span class="fm-muted">This topic was deleted.</span>' : richText(t.body)}</div>
        ${actions('thread', t)}
      </article>
      <div class="fm-replies-head">${st.posts.length} ${st.posts.length === 1 ? 'reply' : 'replies'}</div>`;
    html += st.posts.map(p => `
      <div class="fm-post" id="fm-post-${p.id}">
        <div class="fm-meta">${name(p)} · ${ago(p.created_at)}${edited(p)}</div>
        <div class="fm-body" data-body>${richText(p.body)}</div>
        ${actions('post', p)}
      </div>`).join('');
    if (t.deleted) html += '';
    else if (t.locked) html += '<div class="fm-gate">This topic is locked. No new replies.</div>';
    else {
      const gate = postGate('reply');
      html += gate || `
        <form class="fm-compose reply" id="fmReplyForm">
          <textarea id="fmReplyBody" rows="4" maxlength="5000" placeholder="Write a reply…" required></textarea>
          <div class="fm-compose-foot"><span class="fm-err" id="fmReplyErr"></span><button type="submit" class="fm-btn">Reply</button></div>
        </form>`;
    }
    root.innerHTML = html;
    root.querySelectorAll('.fm-act').forEach(b => b.addEventListener('click', onAction));
    const form = document.getElementById('fmReplyForm');
    if (form) form.addEventListener('submit', async e => {
      e.preventDefault();
      const body = document.getElementById('fmReplyBody').value.trim(), err = document.getElementById('fmReplyErr');
      const btn = form.querySelector('button'); if (!body) return;
      btn.disabled = true; err.textContent = '';
      const { data, error } = await sb().from('forum_posts').insert({ thread_id: t.id, body })
        .select('id,user_id,body,created_at,edited_at,author:profiles(username)').single();
      btn.disabled = false;
      if (error) { err.textContent = friendlyError(error); return; }
      try { window.umami && umami.track('forum-reply'); } catch (x) {}
      st.posts.push(data); t.reply_count++;
      paintThread();
      const el = document.getElementById('fm-post-' + data.id); if (el) el.scrollIntoView({ block: 'center' });
    });
  }

  async function onAction(e) {
    const b = e.currentTarget, act = b.dataset.act, kind = b.dataset.kind, id = Number(b.dataset.id);
    const st = threadState;
    if (act === 'edit') return startEdit(kind, id, b);
    if (act === 'delete') {
      const what = kind === 'thread' ? 'this topic' : 'this reply';
      if (!confirm(`Delete ${what}? This can't be undone.`)) return;
      const { error } = await sb().rpc('forum_delete', { p_kind: kind, p_id: id });
      if (error) return toast(friendlyError(error));
      if (kind === 'thread') {
        if (st.posts.length) { renderThread(st.id); } else { location.hash = '#forum'; }
        return toast('Topic deleted.');
      }
      st.posts = st.posts.filter(p => p.id !== id); st.thread.reply_count = Math.max(0, st.thread.reply_count - 1);
      paintThread(); return toast('Reply deleted.');
    }
    if (act === 'report') {
      const reason = prompt('What’s wrong with this post? (optional)');
      if (reason === null) return;
      const row = kind === 'thread' ? { thread_id: id } : { post_id: id };
      const { error } = await sb().from('forum_reports').insert({ ...row, reason: reason.slice(0, 500) });
      return toast(error ? friendlyError(error) : 'Thanks. A moderator will take a look.');
    }
    if (['pin', 'unpin', 'lock', 'unlock'].includes(act)) {
      const { error } = await sb().rpc('forum_moderate', { p_action: act, p_id: id });
      if (error) return toast(friendlyError(error));
      st.thread.pinned = act === 'pin' ? true : act === 'unpin' ? false : st.thread.pinned;
      st.thread.locked = act === 'lock' ? true : act === 'unlock' ? false : st.thread.locked;
      paintThread();
    }
  }

  function startEdit(kind, id, btn) {
    const st = threadState;
    const row = kind === 'thread' ? st.thread : st.posts.find(p => p.id === id);
    const box = btn.closest(kind === 'thread' ? '.fm-topic' : '.fm-post');
    const bodyEl = box.querySelector('[data-body]');
    const titleEl = box.querySelector('.fm-topic-title');
    bodyEl.innerHTML = `<form class="fm-compose edit">
      ${kind === 'thread' ? `<input type="text" maxlength="120" value="${esc(row.title)}" data-f="title">` : ''}
      <textarea rows="6" maxlength="5000" data-f="body">${esc(row.body)}</textarea>
      <div class="fm-compose-foot"><span class="fm-err"></span><button type="button" class="fm-btn ghost" data-cancel>Cancel</button><button type="submit" class="fm-btn">Save</button></div>
    </form>`;
    if (titleEl) titleEl.hidden = true;
    btn.closest('.fm-acts').hidden = true;
    const form = bodyEl.querySelector('form');
    form.querySelector('[data-cancel]').addEventListener('click', paintThread);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const body = form.querySelector('[data-f=body]').value.trim();
      const title = kind === 'thread' ? form.querySelector('[data-f=title]').value.trim() : null;
      const err = form.querySelector('.fm-err');
      if (!body || (kind === 'thread' && title.length < 3)) { err.textContent = 'Title needs 3+ characters and the message can’t be empty.'; return; }
      const patch = kind === 'thread' ? { title, body } : { body };
      const { data, error } = await sb().from(kind === 'thread' ? 'forum_threads' : 'forum_posts')
        .update(patch).eq('id', id).select('edited_at');
      if (error || !data || !data.length) { err.textContent = error ? friendlyError(error) : 'Couldn’t save. The topic may be locked.'; return; }
      Object.assign(row, patch, { edited_at: data[0].edited_at || new Date().toISOString() });
      paintThread();
    });
  }

  // ── Reports (moderators) ─────────────────────────────────────────────
  async function countReports() {
    const { count } = await sb().from('forum_reports').select('id', { count: 'exact', head: true }).eq('resolved', false);
    const link = document.getElementById('fmReportsLink');
    if (link && count) link.textContent = `Reports (${count})`;
  }
  async function renderReports() {
    root.innerHTML = '<a class="fm-back" href="#forum">← All topics</a><div class="fm-state">Loading…</div>';
    if (!me.ready) return;
    if (!me.admin) { root.innerHTML = '<a class="fm-back" href="#forum">← All topics</a><div class="fm-state">Only moderators can see reports.</div>'; return; }
    const { data, error } = await sb().from('forum_reports')
      .select('id,reason,created_at,thread_id,post_id,thread:forum_threads(id,title),post:forum_posts(id,thread_id,body)')
      .eq('resolved', false).order('created_at', { ascending: false }).limit(100);
    if (error) { root.innerHTML = '<a class="fm-back" href="#forum">← All topics</a><div class="fm-state">Couldn’t load reports.</div>'; return; }
    const items = (data || []).map(r => {
      const tid = r.thread ? r.thread.id : r.post ? r.post.thread_id : null;
      const what = r.thread ? 'Topic: ' + esc(r.thread.title) : r.post ? 'Reply: ' + esc(r.post.body.slice(0, 140)) : '(already deleted)';
      return `<div class="fm-post">
        <div class="fm-meta">${ago(r.created_at)}${r.reason ? ' · “' + esc(r.reason) + '”' : ''}</div>
        <div class="fm-body">${tid ? `<a href="#forum/${tid}">${what}</a>` : what}</div>
        <div class="fm-acts"><button class="fm-act" data-resolve="${r.id}">Mark resolved</button></div>
      </div>`;
    }).join('');
    root.innerHTML = `<a class="fm-back" href="#forum">← All topics</a><h2 class="fm-topic-title">Open reports</h2>${items || '<div class="fm-state">Nothing to review.</div>'}`;
    root.querySelectorAll('[data-resolve]').forEach(b => b.addEventListener('click', async () => {
      const { error } = await sb().rpc('forum_moderate', { p_action: 'resolve', p_id: Number(b.dataset.resolve) });
      if (error) return toast(friendlyError(error));
      renderReports();
    }));
  }

  // ── Who's signed in ──────────────────────────────────────────────────
  document.addEventListener('ss:authchange', async e => {
    me.user = e.detail || null; me.username = null; me.admin = false;
    if (me.user && sb()) {
      const [p, a] = await Promise.all([
        sb().from('profiles').select('username').eq('id', me.user.id).maybeSingle(),
        sb().rpc('forum_is_admin'),
      ]);
      me.username = (p.data && p.data.username) || null;
      me.admin = a.data === true;
    }
    me.ready = true;
    route();
  });

  window.SonicForum = { route };
})();
