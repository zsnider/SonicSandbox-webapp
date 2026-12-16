/*
 * SonicSandbox — Ear Score and skill profile
 * ==========================================
 * Turns each game's Dynamic level into one skill number for the player.
 *
 *   game skill     = level / levels in that game's ladder      (0–1)
 *   category score = weighted mean of its games' skill × 100   (0–100)
 *   Ear Score      = weighted mean of every game's skill × 1000 (0–1000)
 *
 * Games not yet played in Dynamic mode count as 0, so the Ear Score grows both
 * as a player levels up and as they train more kinds of listening. Each game
 * is weighted by its hardest-setting multiplier in scoring.js (EQ Match ×6.4
 * counts most, Spatial ×1.3 least), so harder skills move the score more.
 *
 * LEVELS must match the ladders in dynamic.js and WEIGHT the maxima in
 * scoring.js: `node tools/check-scoring.js` checks both.
 * Never show a game's level count or its skill % to players (levels are
 * provisional); show "Level N" and category scores only.
 *
 * Reads the same storage as dynamic.js: localStorage `ss_dynamic_v1` and, for
 * signed-in players, the Supabase table dynamic_progress (newer copy wins).
 */
(function () {
  'use strict';

  const KEY = 'ss_dynamic_v1';

  const CATEGORIES = [
    { id: 'frequency', name: 'Frequency', short: 'Freq',  color: '#7fc6c4' },
    { id: 'dynamics',  name: 'Dynamics',  short: 'Dyn',   color: '#eca784' },
    { id: 'space',     name: 'Space',     short: 'Space', color: '#b4a8dc' },
    { id: 'effects',   name: 'Effects',   short: 'FX',    color: '#e9c26b' },
    { id: 'theory',    name: 'Theory',    short: 'Theory', color: '#eca08b' },
  ];

  //            id                         name                    category     levels weight  accent
  const GAMES = [
    ['freq-quiz',              'Freq Quiz',             'frequency', 12, 3.79, '#7fc6c4'],
    ['eq-match',               'EQ Match',              'frequency', 14, 6.40, '#8cc8a2'],
    ['quick-eq',               'Quick EQ',              'frequency',  7, 3.52, '#a3b3cd'],
    ['freq-hunter',            'Freq Hunter',           'frequency',  5, 1.80, '#8acbb5'],
    ['compressor',             'Compressor',            'dynamics',   6, 2.80, '#eca784'],
    ['quick-compress',         'Quick Compress',        'dynamics',   4, 2.50, '#a6cb9f'],
    ['level-logic',            'Level Logic',           'dynamics',   8, 4.60, '#e9c26b'],
    ['spatial-specialist',     'Spatial Specialist',    'space',      6, 1.30, '#b4a8dc'],
    ['reverb-master',          'Reverb Master',         'space',      5, 2.20, '#bf9bcb'],
    ['delay-master',           'Delay Master',          'effects',    5, 2.60, '#6fbab0'],
    ['distortion-master',      'Distortion Master',     'effects',    4, 2.20, '#e8826a'],
    ['signal-chain-architect', 'Signal Chain Architect','effects',    7, 3.52, '#adc672'],
    ['chord-quiz',             'Chord Quiz',            'theory',     5, 2.50, '#eca08b'],
    ['interval-master',        'Interval Master',       'theory',     8, 3.00, '#6db7b1'],
    ['progression-detection',  'Progression Detection', 'theory',     5, 1.90, '#eca08b'],
    ['scale-quiz',             'Scale Quiz',            'theory',     7, 2.76, '#70bab4'],
    ['scale-sight',            'Scale Sight',           'theory',     6, 1.85, '#8ea0c8'],
    ['staff-specialist',       'Staff Specialist',      'theory',     6, 1.60, '#ad9bd0'],
  ].map(([id, name, category, levels, weight, accent]) => ({ id, name, category, levels, weight, accent, href: `/${id}/` }));
  const BY_ID = Object.fromEntries(GAMES.map(g => [g.id, g]));

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const levelOf = (g, n) => clamp(Math.round(n || 1), 1, g.levels);

  // ── Progress (local + account) ──────────────────────────────────────────
  function readLocal() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); return (s && s.games) || {}; } catch (e) { return {}; }
  }

  // Returns { gameId: { level, best, rounds, updated } } for games played in Dynamic mode.
  // user: the signed-in user (or null). Local progress saved under another
  // account is ignored, as in dynamic.js.
  async function loadProgress(user) {
    const local = readLocal();
    const out = {};
    for (const g of GAMES) {
      const p = local[g.id];
      if (!p || !(p.rounds > 0)) continue;
      if (user && p.uid && p.uid !== user.id) continue;
      if (!user && p.uid) continue;               // signed out: don't show an account's levels
      out[g.id] = { level: levelOf(g, p.level), best: levelOf(g, Math.max(p.level || 1, p.best || 1)),
                    rounds: p.rounds || 0, updated: p.updated || 0 };
    }
    const ss = window.SonicSandbox;
    if (user && ss && ss.getAllDynamicProgress) {
      let rows = null;
      try { rows = await ss.getAllDynamicProgress(); } catch (e) { rows = null; }
      for (const r of rows || []) {
        const g = BY_ID[r.game]; if (!g || !(r.rounds > 0)) continue;
        const rUpdated = Date.parse(r.updated_at) || 0;
        const l = out[g.id];
        if (!l || rUpdated > l.updated) {
          out[g.id] = { level: levelOf(g, r.level), best: levelOf(g, Math.max(r.best, l ? l.best : 1)),
                        rounds: Math.max(r.rounds || 0, l ? l.rounds : 0), updated: rUpdated };
        } else {
          l.best = Math.max(l.best, levelOf(g, r.best));
        }
      }
    }
    return out;
  }

  // ── Scoring ─────────────────────────────────────────────────────────────
  function compute(progress) {
    const skill = g => (progress[g.id] ? progress[g.id].level / g.levels : 0);
    const wsum = list => list.reduce((a, g) => a + g.weight, 0);
    const mean = list => (wsum(list) ? list.reduce((a, g) => a + g.weight * skill(g), 0) / wsum(list) : 0);
    const categories = CATEGORIES.map(c => {
      const games = GAMES.filter(g => g.category === c.id);
      const rated = games.filter(g => progress[g.id]);
      return { ...c, score: Math.round(mean(games) * 100), rated: rated.length, total: games.length,
               games: games.map(g => ({ ...g, progress: progress[g.id] || null })) };
    });
    const rated = GAMES.filter(g => progress[g.id]).length;
    return { score: Math.round(mean(GAMES) * 1000), rated, total: GAMES.length, categories };
  }

  async function load(user) {
    const progress = await loadProgress(user);
    return { progress, ...compute(progress) };
  }

  // ── Radar chart (SVG string) ────────────────────────────────────────────
  // values: [{ short, score 0–100, color }], drawn clockwise from the top.
  function radarSVG(cats, opts = {}) {
    const size = opts.size || 260, cx = size / 2, cy = size / 2, r = size / 2 - 42;
    const n = cats.length;
    const pt = (i, f) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * r * f, cy + Math.sin(a) * r * f];
    };
    const poly = f => cats.map((_, i) => pt(i, f).map(v => v.toFixed(1)).join(',')).join(' ');
    let s = `<svg class="es-radar" viewBox="0 0 ${size} ${size}" role="img" aria-label="Skill profile">`;
    for (const f of [0.25, 0.5, 0.75, 1]) {
      s += `<polygon points="${poly(f)}" fill="none" stroke="rgba(255,255,255,${f === 1 ? 0.14 : 0.07})" stroke-width="1"/>`;
    }
    cats.forEach((_, i) => { const [x, y] = pt(i, 1); s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.07)"/>`; });
    const vals = cats.map((c, i) => pt(i, Math.max(0.03, c.score / 100)));
    const vpts = vals.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    s += `<polygon points="${vpts}" fill="rgba(227,168,63,0.18)" stroke="#e3a83f" stroke-width="1.75" stroke-linejoin="round"/>`;
    vals.forEach(([x, y], i) => { s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${cats[i].color}" stroke="#101511" stroke-width="1"/>`; });
    cats.forEach((c, i) => {
      const [x, y] = pt(i, 1.2);
      const anchor = Math.abs(x - cx) < 4 ? 'middle' : (x > cx ? 'start' : 'end');
      s += `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" font-family="DM Mono, monospace" font-size="11" fill="#8f998b">${c.name}</text>`;
    });
    return s + '</svg>';
  }

  // ── Level chips on game lists ───────────────────────────────────────────
  // Adds "Lv N" next to the name in every a.game-row that links to a game the
  // player has a Dynamic level in. Safe to call again (replaces old chips).
  function decorateRows(progress, root) {
    if (!document.getElementById('es-chip-css')) {
      const st = document.createElement('style');
      st.id = 'es-chip-css';
      st.textContent = `.es-lv{font-family:'DM Mono',monospace;font-size:10.5px;font-weight:600;
        letter-spacing:.02em;padding:2px 7px;border-radius:20px;white-space:nowrap;
        border:1px solid color-mix(in srgb,var(--es-c) 35%,transparent);
        background:color-mix(in srgb,var(--es-c) 10%,transparent);color:var(--es-c);
        margin-left:8px;vertical-align:1px}
        .game-name-row .es-lv{margin-left:0}`;
      document.head.appendChild(st);
    }
    (root || document).querySelectorAll('a.game-row[href]').forEach(a => {
      a.querySelectorAll('.es-lv').forEach(c => c.remove());
      const id = (a.getAttribute('href') || '').replace(/^\/|\/.*$/g, '');
      const g = BY_ID[id], p = progress[id];
      if (!g || !p) return;
      const chip = document.createElement('span');
      chip.className = 'es-lv';
      chip.style.setProperty('--es-c', g.accent);
      chip.textContent = 'Lv ' + p.level;
      chip.title = 'Your Dynamic mode level';
      const nameRow = a.querySelector('.game-name-row');
      const name = a.querySelector('.game-name');
      if (nameRow) nameRow.appendChild(chip);
      else if (name) name.appendChild(chip);
    });
  }

  window.EarScore = { CATEGORIES, GAMES, load, loadProgress, compute, radarSVG, decorateRows };
})();
