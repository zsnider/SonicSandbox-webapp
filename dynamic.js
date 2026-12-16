/*
 * SonicSandbox — Dynamic mode
 * ===========================
 * Adaptive difficulty. A player starts at Level 1 (the easiest settings) and
 * plays rounds of a few questions. A strong round moves them up a level, a
 * weak one moves them down. Their level is their skill number for that game.
 *
 *   /<game>/?dynamic=1     a game in Dynamic mode
 *
 * Each game page calls DynamicTraining.attach({...}) with an adapter (bottom
 * of the game's index.html). The adapter's apply(params) receives the level's
 * params. Ladders, round rules and level descriptions live here in LADDERS so
 * every game is tuned in one place.
 *
 * Adding a game: add a ladder to LADDERS and give its page an adapter.
 * Uses the overlay/HUD styles from /demo-kit.js (load it first).
 */
(function () {
  'use strict';

  const { injectCSS, setAccentVars, esc } = window.DemoKit;

  const KEY = 'ss_dynamic_v1';
  const HISTORY_MAX = 100;

  // ── Ladders ─────────────────────────────────────────────────────────────
  // Each level changes ONE thing from the level below (more choices, or a
  // subtler change, or less certainty about direction).
  //   rounds:   questions per round
  //   rule / upHint: text for the intro and result cards
  //   up(r):    true → level up      r = { correct, total, avg }
  //   down(r):  true → level down    (avg = mean raw score 0–100, for accuracy games)
  //   levels:   [{ params, chips: [...shown in HUD/intro], unlock: 'what changed' }]

  const fqHz = f => (f >= 1000 ? (f / 1000) + 'k' : String(f));
  const fqLevel = (freqs, gain, direction, unlock) => ({
    params: { freqs, gain, direction },
    chips: [
      `${freqs.length} bands: ${freqs.map(fqHz).join(', ')}`,
      direction === 'boost' ? `+${gain} dB boost` : direction === 'cut' ? `−${gain} dB cut` : `±${gain} dB boost or cut`,
    ],
    unlock,
  });
  const ALL9 = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

  const LADDERS = {
    'freq-quiz': {
      name: 'Freq Quiz', accent: '#4fa3a5', accent2: '#7fc6c4',
      rounds: 5,
      up:   r => r.correct >= 4,
      down: r => r.correct <= 1,
      rule: 'Get 4 of 5 right to level up. Get 1 or fewer right and you drop a level.',
      upHint: 'Get 4 of 5 right to level up.',
      levels: [
        fqLevel([125, 1000, 8000],               12, 'boost', 'Three bands, far apart, with a big boost.'),
        fqLevel([125, 500, 2000, 8000],          12, 'boost', '500 Hz and 2 kHz added.'),
        fqLevel([63, 250, 1000, 4000, 16000],    12, 'boost', 'Five bands, now reaching 63 Hz and 16 kHz.'),
        fqLevel([63, 250, 1000, 4000, 16000],     9, 'boost', 'Smaller boost: +9 dB.'),
        fqLevel([125, 250, 500, 1000, 2000, 4000, 8000], 9, 'boost', 'Seven bands, one octave apart.'),
        fqLevel(ALL9,                             9, 'boost', 'All nine bands.'),
        fqLevel(ALL9,                             9, 'both',  'Boosts and cuts: the band may be cut instead.'),
        fqLevel(ALL9,                             6, 'both',  'Smaller change: ±6 dB.'),
        fqLevel(ALL9,                             4, 'both',  'Subtle: ±4 dB.'),
        fqLevel(ALL9,                             3, 'both',  'Very subtle: ±3 dB.'),
        fqLevel(ALL9,                             2, 'both',  'Expert: ±2 dB.'),
        fqLevel(ALL9,                             2, 'cut',   'Cuts only at −2 dB: the hardest to hear.'),
      ],
    },
  };

  // ── Storage (local; one entry per game) ─────────────────────────────────
  function loadAll() {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object' || !s.games) s = { games: {} };
    return s;
  }
  function saveAll(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function progress(gameId) {
    const L = LADDERS[gameId];
    const g = loadAll().games[gameId] || {};
    const max = L ? L.levels.length : 1;
    const clamp = n => Math.min(max, Math.max(1, Math.round(n || 1)));
    return { level: clamp(g.level), best: clamp(g.best || g.level), rounds: g.rounds || 0, history: g.history || [] };
  }
  function setProgress(gameId, p) {
    const s = loadAll();
    s.games[gameId] = { level: p.level, best: p.best, rounds: p.rounds, history: p.history.slice(-HISTORY_MAX) };
    saveAll(s);
  }

  // ── URL helpers ─────────────────────────────────────────────────────────
  function params() { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(); } }
  function isDynamicMode() { return params().get('dynamic') === '1'; }
  // Free-play page: no query string at all (not Daily, Battle, bot, etc.)
  function isPlainPage() { return [...params().keys()].length === 0; }
  function freeUrl() { return location.pathname; }
  function dynamicUrl() { return location.pathname + '?dynamic=1'; }

  // ── Mode switch (Free play | Dynamic) at the start of the settings bar ──
  function injectModeSwitch(dynamicOn) {
    const row = document.querySelector('.settings-bar .settings-row');
    if (!row || row.querySelector('.dyn-mode')) return;
    const wrap = document.createElement('span');
    wrap.className = 'dyn-mode';
    wrap.style.display = 'contents';
    wrap.innerHTML = `<span class="label">Mode</span>
      <div class="pill${dynamicOn ? '' : ' active'}" data-mode="free" title="Choose your own settings">Free play</div>
      <div class="pill${dynamicOn ? ' active' : ''}" data-mode="dynamic" title="Difficulty adapts as you improve">Dynamic</div>
      <div class="vdiv"></div>`;
    wrap.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'); if (!m) return;
      if (m.dataset.mode === 'dynamic' && !dynamicOn) location.href = dynamicUrl();
      if (m.dataset.mode === 'free' && dynamicOn) location.href = freeUrl();
    });
    row.insertBefore(wrap, row.firstChild);
  }

  function lockControls(cfg, on) {
    (cfg.lockSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => {
      el.classList.toggle('dt-locked', on);
      if (on) { el.setAttribute('aria-disabled', 'true'); el.title = 'Set by your Dynamic level'; }
    }));
  }

  // ── In-game attach ──────────────────────────────────────────────────────
  /**
   * cfg = {
   *   gameId,                    // key in LADDERS
   *   roundFn: 'newRound',       // global function that starts a question
   *   answerFns: ['submitAnswer'],
   *   skipFns:   ['skipRound'],  // count as a miss
   *   getScore(), getStreak(), isAnswered(),
   *   getRaw(),                  // optional: raw 0–100 of the last answer (accuracy games)
   *   apply(params, level),      // set the game to this level's settings
   *   lockSelectors: [...],      // controls the ladder decides
   *   ready(),                   // optional promise awaited before start
   *   start(),                   // begin the first question (called from a click)
   *   stop(),                    // silence the game's audio
   * }
   */
  function attach(cfg) {
    const L = LADDERS[cfg.gameId];
    if (!L) return null;
    const on = isDynamicMode();
    if (on || isPlainPage()) injectModeSwitch(on);
    if (!on) return null;

    injectCSS();
    let prog = progress(cfg.gameId);
    let results = [];        // [{ correct, points, raw }]
    let finished = true;     // true until the first round starts
    let levelAtStart = prog.level;

    const lv = () => L.levels[prog.level - 1];
    function applyLevel() {
      try { cfg.apply(lv().params, prog.level); } catch (e) { console.warn('[Dynamic] apply failed', e); }
    }
    applyLevel();
    lockControls(cfg, true);

    // HUD strip under the game bar
    const hud = document.createElement('div');
    hud.className = 'dt-hud'; setAccentVars(hud, L);
    const bar = document.querySelector('.game-bar');
    if (bar && bar.parentNode) bar.parentNode.insertBefore(hud, bar.nextSibling); else document.body.prepend(hud);
    function paintHud() {
      hud.innerHTML = `<span class="dt-hud-tag">Dynamic · Level ${prog.level}/${L.levels.length}</span>
        <span class="dt-hud-game">${lv().chips.map(esc).join(' · ')}</span>
        <span class="dt-hud-dots">${Array.from({ length: L.rounds }, (_, i) => {
          const r = results[i];
          const cls = r ? (r.correct ? ' c' : ' w') : (i === results.length && !finished ? ' cur' : '');
          return `<span class="dt-dot${cls}"></span>`;
        }).join('')}</span>
        <a class="dt-hud-exit" href="${freeUrl()}">Exit</a>`;
    }
    paintHud();

    // Wrap answer + skip functions to record each question
    const wrap = (name, isSkip) => {
      const orig = window[name];
      if (typeof orig !== 'function') return;
      window[name] = function () {
        if (finished || results.length >= L.rounds) return;
        // Record only when this call resolves an open question (unanswered → answered)
        const s0 = cfg.getScore(), was = cfg.isAnswered();
        const ret = orig.apply(this, arguments);
        if (!was && cfg.isAnswered()) {
          const points = Math.max(0, cfg.getScore() - s0);
          const correct = !isSkip && cfg.getStreak() > 0;
          const raw = isSkip ? 0 : (cfg.getRaw ? cfg.getRaw() : (correct ? 100 : 0));
          results.push({ correct, points, raw });
          paintHud();
        }
        return ret;
      };
    };
    (cfg.answerFns || ['submitAnswer']).forEach(n => wrap(n, false));
    (cfg.skipFns || []).forEach(n => wrap(n, true));

    // Wrap the question function: after the last question, score the round
    const roundName = cfg.roundFn || 'newRound';
    const origRound = window[roundName];
    window[roundName] = function () {
      if (finished) return;
      if (results.length >= L.rounds) { finishRound(); return; }
      return origRound.apply(this, arguments);
    };

    function startRound() {
      results = [];
      levelAtStart = prog.level;
      applyLevel();
      finished = false;
      paintHud();
      try { cfg.start(); } catch (e) { console.error(e); }
    }

    function finishRound() {
      if (finished) return;
      finished = true;
      try { cfg.stop && cfg.stop(); } catch (e) {}
      const total = results.length;
      const correct = results.filter(r => r.correct).length;
      const points = results.reduce((a, r) => a + r.points, 0);
      const avg = total ? Math.round(results.reduce((a, r) => a + r.raw, 0) / total) : 0;
      const r = { correct, total, avg };
      const from = prog.level, max = L.levels.length;
      let outcome = 'stay';
      if (L.up(r)) outcome = from < max ? 'up' : 'top';
      else if (L.down(r) && from > 1) outcome = 'down';
      const to = outcome === 'up' ? from + 1 : outcome === 'down' ? from - 1 : from;
      prog = {
        level: to, best: Math.max(prog.best, to), rounds: prog.rounds + 1,
        history: prog.history.concat([{ t: Date.now(), level: from, correct, total, points, avg, outcome }]),
      };
      setProgress(cfg.gameId, prog);
      try { if (window.umami) umami.track('dynamic-round', { game: cfg.gameId, level: from, correct, total, outcome }); } catch (e) {}
      paintHud();
      showResult({ from, to, outcome, correct, total, points, avg });
    }

    const ready = Promise.resolve(cfg.ready ? cfg.ready() : null).catch(() => {});

    // ── Overlays ──
    function levelTrack(current) {
      return `<div class="dyn-track">${L.levels.map((_, i) => {
        const n = i + 1;
        const cls = n === current ? ' cur' : n <= prog.best ? ' done' : '';
        return `<span class="dyn-step${cls}" title="Level ${n}"></span>`;
      }).join('')}</div>`;
    }

    function showIntro() {
      const ov = document.createElement('div');
      ov.className = 'dt-overlay'; setAccentVars(ov, L);
      const first = prog.rounds === 0;
      ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dynTitle">
        <div class="dt-eyebrow">Dynamic mode</div>
        <h2 class="dt-title" id="dynTitle">${esc(L.name)}<small>Level ${prog.level} of ${L.levels.length}</small></h2>
        ${levelTrack(prog.level)}
        <p class="dt-sub">${first
          ? 'The difficulty adapts to you. You start on the easiest settings and they get harder as you improve. Your level is your skill rating for this game.'
          : `Welcome back. Your best so far is Level ${prog.best}.`}</p>
        <div class="dt-chips"><span class="dt-chip">${L.rounds} questions per round</span>${lv().chips.map(c => `<span class="dt-chip">${esc(c)}</span>`).join('')}</div>
        <p class="dt-sub" style="margin-top:12px">${esc(L.rule)}</p>
        <div class="dt-actions">
          <button class="dt-btn primary" data-act="start">Start Level ${prog.level} &rarr;</button>
          <a class="dt-link" href="${freeUrl()}">Free play instead</a>
        </div>
        <div class="dt-hint">Each question plays a random loop. Settings are set by your level.</div>
      </div>`;
      document.body.appendChild(ov);
      const btn = ov.querySelector('[data-act="start"]');
      btn.focus();
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Loading…';
        await Promise.race([ready, new Promise(r => setTimeout(r, 4000))]);
        ov.remove(); startRound();
      });
    }

    function showResult(r) {
      const ov = document.createElement('div');
      ov.className = 'dt-overlay'; setAccentVars(ov, L);
      const next = L.levels[r.to - 1];
      const head = {
        up:   `Level up! <span class="dyn-arrow">${r.from} &rarr; ${r.to}</span>`,
        top:  `Top level held`,
        stay: `Level ${r.to}`,
        down: `Back to Level ${r.to}`,
      }[r.outcome];
      const msg = {
        up:   `New at Level ${r.to}: ${esc(next.unlock)}`,
        top:  `You're at the hardest level. Keep it up.`,
        stay: esc(L.upHint),
        down: `Settle in here, then climb back.`,
      }[r.outcome];
      const dots = results.map(x => `<span class="dt-dot ${x.correct ? 'c' : 'w'}"></span>`).join('');
      ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dynResTitle">
        <div class="dt-eyebrow">Dynamic · ${esc(L.name)}</div>
        <h2 class="dt-title dyn-${r.outcome}" id="dynResTitle">${head}</h2>
        <div class="dt-result-score"><span class="dt-big">${r.correct}/${r.total}</span><span class="dt-big-lbl">correct &middot; ${r.points} points</span></div>
        <div class="dt-rounds">${dots}</div>
        ${levelTrack(r.to)}
        <p class="dt-sub">${msg}</p>
        <div class="dt-chips">${next.chips.map(c => `<span class="dt-chip">${esc(c)}</span>`).join('')}</div>
        <div class="dt-actions">
          <button class="dt-btn primary" data-act="next">Play Level ${r.to} &rarr;</button>
          <a class="dt-link" href="${freeUrl()}">Done</a>
        </div>
      </div>`;
      document.body.appendChild(ov);
      const btn = ov.querySelector('[data-act="next"]');
      btn.focus();
      btn.addEventListener('click', () => { ov.remove(); startRound(); });
    }

    // Extra styles (level track + outcome colours)
    if (!document.getElementById('dyn-css')) {
      const st = document.createElement('style'); st.id = 'dyn-css';
      st.textContent = `
        .dyn-track{display:flex;gap:4px;margin:14px 0 6px}
        .dyn-step{flex:1;height:6px;border-radius:3px;background:var(--border2,rgba(236,230,211,.18))}
        .dyn-step.done{background:color-mix(in srgb,var(--dt-accent) 45%,transparent)}
        .dyn-step.cur{background:var(--dt-accent2);box-shadow:0 0 0 2px color-mix(in srgb,var(--dt-accent) 35%,transparent)}
        .dyn-arrow{font-family:'DM Mono',monospace;font-size:.55em;color:var(--muted,#8f998b);margin-left:8px;vertical-align:middle}
        .dt-title.dyn-up{color:var(--green,#8fbf7f)}
        .dt-title.dyn-down{color:var(--red,#e07b62)}`;
      document.head.appendChild(st);
    }

    showIntro();
    return { level: () => prog.level };
  }

  // Extra keys for a game's scoring settings while in Dynamic mode, so saved
  // scores can be told apart: { dynamic: <level> }. (Not "mode": some games
  // already use that key for scoring.)
  function tag(gameId) {
    if (!isDynamicMode() || !LADDERS[gameId]) return {};
    return { dynamic: progress(gameId).level };
  }

  window.DynamicTraining = { LADDERS, attach, progress, isDynamicMode, tag };
})();
