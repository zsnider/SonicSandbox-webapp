/*
 * SonicSandbox — Daily Training
 * =============================
 * A short session of 3 "drills" a day. A drill is one game with locked,
 * beginner-friendly settings plus its own pink-noise demo. Each day picks a
 * different combination from the LIBRARY below (same for everyone that day).
 *
 *   /daily/                      hub: today's drills, progress, streak
 *   /<game>/?daily=1             a game in Daily Training mode
 *
 * Each game page calls DailyTraining.attach({...}) with a small adapter
 * (bottom of the game's index.html). The adapter's lock(params) receives the
 * drill's params, so one game can offer several drills.
 *
 * Adding a drill: add an entry to LIBRARY (and a demo in DEMOS if it's a new
 * game). Adding a game: add it to GAMES and give its page an adapter.
 */
(function () {
  'use strict';

  // Demo engine, drawing helpers and modal styles live in /demo-kit.js (load it first)
  const { injectCSS, setAccentVars, esc, biquad, magDB, responseDB, fx, rgba, label, eqGrid, dbY, eqCurve, eqNode, tag, roundRect, check, pads, ease, clamp01, lerp, lerpLog, makePink, filt, chain, Patch, HIT, hitEnv, hitsNode, DRY_COMP, compNode, autoMakeup, transferDb, transferPlot, hitsWave, DemoPlayer, TGT, GREY } = window.DemoKit;

  // This is the Audio Processing track. A Music Theory track can reuse the
  // same engine later with its own GAMES/LIBRARY and storage key.
  const TRACK = { id: 'audio', name: 'Audio Processing' };

  // ── Games ───────────────────────────────────────────────────────────────
  // family: each day takes one game from each family in FAMILIES.
  // rank:   order within a session (quick recognition first, matching last).
  const FAMILIES = ['eq', 'dynamics', 'space'];
  const GAMES = {
    'freq-quiz':          { name: 'Freq Quiz',          path: '/freq-quiz/',          accent: '#4fa3a5', accent2: '#7fc6c4', family: 'eq',       rank: 1 },
    'quick-eq':           { name: 'Quick EQ',           path: '/quick-eq/',           accent: '#7c8fb0', accent2: '#a3b3cd', family: 'eq',       rank: 2 },
    'quick-compress':     { name: 'Quick Compress',     path: '/quick-compress/',     accent: '#7fae7a', accent2: '#a6cb9f', family: 'dynamics', rank: 3 },
    'level-logic':        { name: 'Level Logic',        path: '/level-logic/',        accent: '#d6a232', accent2: '#e9c26b', family: 'dynamics', rank: 4 },
    'spatial-specialist': { name: 'Spatial Specialist', path: '/spatial-specialist/', accent: '#8f7fc0', accent2: '#b4a8dc', family: 'space',    rank: 5 },
    'freq-hunter':        { name: 'Freq Hunter',        path: '/freq-hunter/',        accent: '#5bab94', accent2: '#8acbb5', family: 'space',    rank: 6 },
    'eq-match':           { name: 'EQ Match',           path: '/eq-match/',           accent: '#5ea97d', accent2: '#8cc8a2', family: 'eq',       rank: 7 },
    'compressor':         { name: 'Compressor',         path: '/compressor/',         accent: '#e0855a', accent2: '#eca784', family: 'dynamics', rank: 8 },
  };

  // ── Drill library ───────────────────────────────────────────────────────
  const LIBRARY = [
    { id: 'quick-eq/easy', game: 'quick-eq', variant: 'Easy', rounds: 5, demo: 'quick-eq',
      skill: 'EQ recognition', settings: '1 band · Easy · Loops',
      blurb: 'Two EQ curves, one sound. Pick the curve you hear.', params: {} },

    { id: 'freq-quiz/4-band', game: 'freq-quiz', variant: '4 bands', rounds: 5, demo: 'freq-quiz',
      skill: 'Frequency recognition', settings: '+12 dB boost · 125, 500, 2k, 8k',
      blurb: 'One band is boosted. Name the frequency.', params: { freqs: [125, 500, 2000, 8000] } },
    { id: 'freq-quiz/5-band', game: 'freq-quiz', variant: '5 bands', rounds: 5, demo: 'freq-quiz',
      skill: 'Frequency recognition', settings: '+12 dB boost · 63, 250, 1k, 4k, 16k',
      blurb: 'One band is boosted. Name the frequency.', params: { freqs: [63, 250, 1000, 4000, 16000] } },

    { id: 'eq-match/peak-boost', game: 'eq-match', variant: 'Peak boost', rounds: 3, demo: 'eq-match',
      skill: 'EQ matching', settings: '1 band · Peaking · Boost 10–12 dB · 100 Hz–10 kHz',
      blurb: 'A hidden peak boost is on the target. Drag your EQ to match it.', params: { types: ['peaking'], dir: 'boost' } },
    { id: 'eq-match/peak-cut', game: 'eq-match', variant: 'Peak cut', rounds: 3, demo: 'eq-match',
      skill: 'EQ matching', settings: '1 band · Peaking · Cut 10–12 dB · 100 Hz–10 kHz',
      blurb: 'A hidden peak cut is on the target. Find what’s missing.', params: { types: ['peaking'], dir: 'cut' } },
    { id: 'eq-match/shelf', game: 'eq-match', variant: 'Shelves', rounds: 3, demo: 'eq-match',
      skill: 'EQ matching', settings: '1 band · Low or high shelf · Boost 10–12 dB · 100 Hz–10 kHz',
      blurb: 'A hidden shelf lifts the lows or the highs. Find its corner.', params: { types: ['lowshelf', 'highshelf'], dir: 'boost' } },

    { id: 'level-logic/easy', game: 'level-logic', variant: 'Easy', rounds: 5, demo: 'level-logic',
      skill: 'Level changes', settings: 'Up only · 3, 6, 9, 12 dB · Loops',
      blurb: 'B is louder than A. Name how many dB.', params: { difficulty: 'easy', direction: 'up' } },

    { id: 'spatial/panning', game: 'spatial-specialist', variant: 'Panning', rounds: 5, demo: 'spatial',
      skill: 'Stereo placement', settings: 'Panning · Loops',
      blurb: 'Find where the sound sits between left and right.', params: { mode: 'panning' } },
    { id: 'spatial/width', game: 'spatial-specialist', variant: 'Width', rounds: 5, demo: 'spatial',
      skill: 'Stereo width', settings: 'Width · Loops',
      blurb: 'Judge how wide the stereo image is, from mono to full stereo.', params: { mode: 'width' } },

    { id: 'freq-hunter/freq-pan', game: 'freq-hunter', variant: 'Freq + Pan', rounds: 5, demo: 'freq-hunter',
      skill: 'Frequency and placement', settings: 'Freq + Pan · Medium width (Q 2) · Loops',
      blurb: 'One slice of the sound plays somewhere in the stereo field. Click where you hear it.', params: { mode: 'freqpan', q: 2 } },

    { id: 'quick-compress/easy', game: 'quick-compress', variant: 'Easy', rounds: 5, demo: 'quick-compress',
      skill: 'Hearing compression', settings: 'Easy · 20:1 ratio · −30 dB threshold · Loops',
      blurb: 'Two versions play at the same loudness. One is compressed. Pick it.', params: { tier: 'easy' } },

    { id: 'compressor/threshold', game: 'compressor', variant: 'Threshold', rounds: 3, demo: 'compressor',
      skill: 'Compression matching', settings: 'Threshold + makeup · Ratio 4:1 or higher · Loops',
      blurb: 'Match a hidden compressor by setting its threshold and makeup gain.',
      params: { difficulty: 'easy', ratioMin: 4, threshold: [-40, -10] } },
    { id: 'compressor/ratio', game: 'compressor', variant: 'Ratio', rounds: 3, demo: 'compressor',
      skill: 'Compression matching', settings: 'Ratio only · Loops',
      blurb: 'Everything else already matches. Find the hidden ratio.',
      params: { difficulty: 'custom', active: ['ratio'], threshold: [-40, -20] } },
  ];
  LIBRARY.forEach(d => Object.assign(d, { name: GAMES[d.game].name, path: GAMES[d.game].path, accent: GAMES[d.game].accent, accent2: GAMES[d.game].accent2 }));
  const BY_ID = Object.fromEntries(LIBRARY.map(d => [d.id, d]));

  const KEY = 'ss_daily_v1';

  // ── Dates (local time) ──────────────────────────────────────────────────
  function dayStr(d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }
  function today() { return dayStr(new Date()); }
  function shiftDay(str, n) { const [y, m, d] = str.split('-').map(Number); const dt = new Date(y, m - 1, d); dt.setDate(dt.getDate() + n); return dayStr(dt); }
  function yesterday() { return shiftDay(today(), -1); }

  // ── Daily plan (deterministic per date) ─────────────────────────────────
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pickPlan(date, salt) {
    const rng = mulberry(hashStr(`${TRACK.id}|${date}|${salt || 0}`));
    const pick = arr => arr[Math.floor(rng() * arr.length)];
    const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const ids = fam => shuffle(Object.keys(GAMES).filter(g => GAMES[g].family === fam));
    const games = FAMILIES.map(f => pick(ids(f))).sort((a, b) => GAMES[a].rank - GAMES[b].rank);
    return games.map(g => pick(LIBRARY.filter(d => d.game === g)).id);
  }
  function planIdsFor(date) {
    const p = pickPlan(date, 0);
    const y = pickPlan(shiftDay(date, -1), 0).slice().sort().join();
    return p.slice().sort().join() === y ? pickPlan(date, 1) : p;   // never repeat yesterday's exact set
  }

  // ── Storage ─────────────────────────────────────────────────────────────
  function blank() { return { date: today(), plan: null, results: {}, streak: 0, best: 0, lastDone: null, history: [] }; }
  function load() {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = blank();
    s.results = s.results || {}; s.history = s.history || [];
    let dirty = false;
    if (s.date !== today()) { s.date = today(); s.results = {}; s.plan = null; dirty = true; }
    // Keep today's plan fixed once chosen, even if the library changes mid-day
    if (!Array.isArray(s.plan) || s.plan.length !== 3 || !s.plan.every(id => BY_ID[id])) { s.plan = planIdsFor(today()); dirty = true; }
    if (dirty) save(s);
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function plan(s) { s = s || load(); return s.plan.map(id => BY_ID[id]); }

  function currentStreak(s) {
    s = s || load();
    return (s.lastDone === today() || s.lastDone === yesterday()) ? (s.streak || 0) : 0;
  }
  function isComplete(s) { s = s || load(); return plan(s).every(d => s.results[d.id]); }
  function nextDrill(s) { s = s || load(); return plan(s).find(d => !s.results[d.id]) || null; }
  function totals(s) {
    s = s || load();
    let score = 0, correct = 0, total = 0;
    plan(s).forEach(d => { const r = s.results[d.id]; if (r) { score += r.score; correct += r.correct; total += r.total; } });
    return { score, correct, total };
  }
  function gameUrl(d) { return d.path + '?daily=1'; }

  function recordDrill(id, result) {
    const s = load();
    const wasComplete = isComplete(s);
    s.results[id] = result;
    let justCompleted = false;
    if (!wasComplete && isComplete(s)) {
      justCompleted = true;
      if (s.lastDone !== today()) {
        s.streak = (s.lastDone === yesterday()) ? (s.streak || 0) + 1 : 1;
        s.lastDone = today();
        s.best = Math.max(s.best || 0, s.streak);
      }
      const t = totals(s);
      s.history = s.history.filter(h => h.date !== today());
      const uid = (window.SonicSandbox && SonicSandbox.getUser && SonicSandbox.getUser()) ? SonicSandbox.getUser().id : null;
      s.history.push({ date: today(), score: t.score, correct: t.correct, total: t.total, plan: s.plan.slice(), uid });
      s.history = s.history.slice(-60);
    }
    save(s);
    if (justCompleted) {
      const t = totals(s);
      submitPending();
      try { if (window.umami) umami.track('daily-training-complete', { score: t.score, streak: s.streak, plan: s.plan.join(',') }); } catch (e) {}
    }
    return { state: s, justCompleted };
  }

  // ── Saving the session total (leaderboard) ──────────────────────────────
  // The session total is sent once per day with settings.date = the plan date.
  // It can fail (the server allows 10 saves a minute and the last drill's rounds
  // were just saved; offline; not signed in yet), so unsent days stay pending
  // and are retried: after a minute, and on every page that loads daily.js.
  const SENT_KEY = 'ss_daily_sent_v1';
  function sentDates() { try { return JSON.parse(localStorage.getItem(SENT_KEY)) || []; } catch (e) { return []; } }
  function markSent(date) { try { localStorage.setItem(SENT_KEY, JSON.stringify(sentDates().concat(date).slice(-30))); } catch (e) {} }
  let submitting = false, retryTimer = null;
  async function submitPending() {
    if (submitting || !window.SonicSandbox || !SonicSandbox.saveScore) return;
    submitting = true;
    try {
      const user = SonicSandbox.authReady ? await SonicSandbox.authReady() : SonicSandbox.getUser();
      if (!user) return;
      const sent = sentDates();
      // Today and yesterday only (a session counts for the day of its drills)
      const due = load().history.filter(h => (h.date === today() || h.date === yesterday())
        && !sent.includes(h.date) && (!h.uid || h.uid === user.id));
      for (const h of due) {
        const r = await SonicSandbox.saveScore({ game: 'daily-training', correct: true, roundScore: h.score,
                                                 settings: { date: h.date, plan: h.plan || [] } });
        if (r && r.ok) { markSent(h.date); continue; }
        if (!retryTimer) retryTimer = setTimeout(() => { retryTimer = null; submitPending(); }, 65000);
        break;
      }
    } catch (e) {
    } finally { submitting = false; }
  }
  // Send anything left over from an earlier visit once auth is known
  setTimeout(submitPending, 1500);

  // ── Demo scripts (keyed by drill.demo; receive the drill) ───────────────
  // Every drill's demo uses this format: an array of steps
  //   { ms, cap (HTML caption), audio: Patch, draw(g, W, H, p, ms) }
  // where p = step progress 0..1 and ms = time into the step.
  const DEMOS = {
    'quick-eq': (G) => {
      const boost = [{ type: 'peaking', freq: 1000, gain: 10, Q: 0.7 }];
      const cut = [{ type: 'peaking', freq: 1000, gain: -10, Q: 0.7 }];
      const P = 1250;
      return [
        { ms: 3200, cap: 'This is pink noise: the <b>DRY</b> signal. Every frequency, evenly balanced.', audio: Patch.dry,
          draw(g, W, H) { eqGrid(g, 16, 14, W - 32, H - 28); eqCurve(g, 16, 14, W - 32, H - 28, [], GREY); tag(g, 'DRY', 24, 30, GREY); } },
        { ms: 3600, cap: 'The <b>TARGET</b> is the same sound with an EQ applied. Here, a boost around 1 kHz.', audio: Patch.eq(boost),
          draw(g, W, H, p) { eqGrid(g, 16, 14, W - 32, H - 28); const k = ease(Math.min(1, p * 2.5)); eqCurve(g, 16, 14, W - 32, H - 28, [{ ...boost[0], gain: 10 * k }], TGT); tag(g, 'TARGET', 24, 30, TGT, true); } },
        { ms: 5000, cap: 'Flip between <b>TARGET</b> and <b>DRY</b> (Space or D) to hear exactly what the EQ changed.', audio: Patch.abToggle(boost, P),
          draw(g, W, H, p, ms) { const on = Math.floor(ms / P) % 2 === 0; eqGrid(g, 16, 14, W - 32, H - 28); eqCurve(g, 16, 14, W - 32, H - 28, on ? boost : [], on ? TGT : GREY); const w = tag(g, 'TARGET', 24, 30, TGT, on); tag(g, 'DRY', 30 + w, 30, GREY, !on); } },
        { ms: 4400, cap: 'Two curves appear, <b>A</b> and <b>B</b>. Only one of them is on the TARGET.', audio: Patch.eq(boost),
          draw(g, W, H) { const w = (W - 44) / 2; [[boost, 'A', 16], [cut, 'B', 28 + w]].forEach(([b, n, x]) => { g.strokeStyle = 'rgba(236,230,211,0.12)'; roundRect(g, x, 12, w, H - 24, 8); g.stroke(); eqGrid(g, x + 6, 18, w - 12, H - 36); eqCurve(g, x + 6, 18, w - 12, H - 36, b, G.accent2); tag(g, n, x + 12, 34, G.accent2); }); } },
        { ms: 3800, cap: 'You heard a boost, so the answer is <b>A</b>. Click a curve or press <b>1</b> / <b>2</b>.', audio: Patch.eq(boost),
          draw(g, W, H, p) { const w = (W - 44) / 2; [[boost, 'A', 16, true], [cut, 'B', 28 + w, false]].forEach(([b, n, x, ok]) => { g.save(); g.globalAlpha = ok ? 1 : 0.4; g.strokeStyle = ok && p > 0.15 ? '#8fbf7f' : 'rgba(236,230,211,0.12)'; g.lineWidth = ok && p > 0.15 ? 2 : 1; roundRect(g, x, 12, w, H - 24, 8); g.stroke(); eqGrid(g, x + 6, 18, w - 12, H - 36); eqCurve(g, x + 6, 18, w - 12, H - 36, b, ok ? TGT : G.accent2); tag(g, n, x + 12, 34, G.accent2); g.restore(); if (p > 0.15) check(g, x + w - 22, 34, ok); }); } },
      ];
    },

    'freq-quiz': (G) => {
      const INFO = {
        63: ['63', '<b>63 Hz</b>: sub. Felt more than heard: rumble and weight.'],
        125: ['125', '<b>125 Hz</b>: the lows. Thump, boom and warmth.'],
        250: ['250', '<b>250 Hz</b>: low-mids. Warmth that turns muddy.'],
        500: ['500', '<b>500 Hz</b>: the body. Boxy and hollow when boosted.'],
        1000: ['1k', '<b>1 kHz</b>: the mids. Honky, like a telephone.'],
        2000: ['2k', '<b>2 kHz</b>: presence. Nasal, forward, in your face.'],
        4000: ['4k', '<b>4 kHz</b>: edge. Bite, attack and harshness.'],
        8000: ['8k', '<b>8 kHz</b>: brilliance. Hiss, sizzle and sparkle.'],
        16000: ['16k', '<b>16 kHz</b>: air. A faint shimmer at the very top.'],
      };
      const F = G.params.freqs, L = F.map(f => INFO[f][0]);
      const bump = f => [{ type: 'peaking', freq: f, gain: 12, Q: 1.4 }];
      const mi = Math.floor(F.length / 2), M = F[mi];
      const curve = (g, W, H, bands, color) => { eqGrid(g, 16, 10, W - 32, H - 84); eqCurve(g, 16, 10, W - 32, H - 84, bands, color); };
      const pad = (g, W, H, hi, st) => pads(g, W, H, L, hi, st, G.accent, G.accent2);
      return [
        { ms: 3000, cap: `Each round, <b>one band is boosted by 12 dB</b>. Today’s bands: ${L.join(', ')}. First, a tour:`, audio: Patch.dry,
          draw(g, W, H) { curve(g, W, H, [], GREY); pad(g, W, H, -1); } },
        ...F.map((f, i) => ({ ms: 2300, cap: INFO[f][1], audio: Patch.eq(bump(f)),
          draw(g, W, H) { curve(g, W, H, bump(f), G.accent2); pad(g, W, H, i); } })),
        { ms: 5000, cap: 'Now a mystery boost. Flip between <b>FILTERED</b> and <b>DRY</b> (Space or D) to hear what sticks out.', audio: Patch.abToggle(bump(M), 1250),
          draw(g, W, H, p, ms) { const on = Math.floor(ms / 1250) % 2 === 0; curve(g, W, H, [], GREY); label(g, '?', W / 2, (H - 84) / 2 + 10, G.accent2, 34, 'center', '600'); const w = tag(g, 'FILTERED', 24, 26, G.accent2, on); tag(g, 'DRY', 30 + w, 26, GREY, !on); pad(g, W, H, -1); } },
        { ms: 3600, cap: `That was <b>${L[mi]}</b>. Click the matching pad to answer.`, audio: Patch.eq(bump(M)),
          draw(g, W, H) { curve(g, W, H, bump(M), '#8fbf7f'); pad(g, W, H, mi, 'ok'); } },
      ];
    },

    'eq-match': (G) => {
      const P = G.params, RNG = [100, 10000];
      const shelf = P.types[0] !== 'peaking', sign = P.dir === 'cut' ? -1 : 1;
      const T = shelf ? { type: 'highshelf', freq: 3000, gain: 11 } : { type: 'peaking', freq: 2000, gain: 11 * sign, Q: 1.4 };
      const U0 = shelf ? { type: 'highshelf', freq: 8000, gain: 0 } : { type: 'peaking', freq: 500, gain: 0, Q: 1.4 };
      const UF = shelf ? { ...T, freq: 3400, gain: 10 } : { ...T, freq: 1800, gain: 10 * sign };
      const DRAG = 4.6; // seconds of the drag animation
      const userAt = t => { const a = ease(clamp01(t / (DRAG * 0.4))), b = ease(clamp01((t - DRAG * 0.45) / (DRAG * 0.5))); return { ...U0, gain: lerp(U0.gain, UF.gain, a), freq: lerpLog(U0.freq, UF.freq, b) }; };
      const box = (W, H) => [16, 12, W - 32, H - 24];
      const plot = (g, W, H, bands, color, alpha) => { const [x, y, w, h] = box(W, H); eqCurve(g, x, y, w, h, bands, color, alpha); };
      const grid = (g, W, H) => { const [x, y, w, h] = box(W, H); eqGrid(g, x, y, w, h, RNG); };
      const node = (g, W, H, b, color) => { const [x, y, w, h] = box(W, H); eqNode(g, x, y, w, h, b, color); };
      const steps = [];
      if (shelf) {
        const lo = { type: 'lowshelf', freq: 200, gain: 11 };
        steps.push(
          { ms: 3400, cap: 'A <b>low shelf</b> lifts everything below its corner frequency…', audio: Patch.eq([lo]),
            draw(g, W, H) { grid(g, W, H); plot(g, W, H, [lo], TGT); tag(g, 'LOW SHELF', 24, 28, TGT, true); } },
          { ms: 3400, cap: '…and a <b>high shelf</b> lifts everything above it. Each round hides one of them, boosted 10–12 dB.', audio: Patch.eq([T]),
            draw(g, W, H) { grid(g, W, H); plot(g, W, H, [T], TGT); tag(g, 'HIGH SHELF', 24, 28, TGT, true); } });
      } else {
        steps.push(
          { ms: 4000, cap: `The <b>TARGET</b> hides one peak ${sign > 0 ? 'boost' : 'cut'} of 10–12 dB, somewhere between 100 Hz and 10 kHz.${sign < 0 ? ' Cuts are subtler: listen for what’s missing.' : ''}`, audio: Patch.eq([T]),
            draw(g, W, H) { grid(g, W, H); label(g, '?', W / 2, H / 2, TGT, 34, 'center', '600'); tag(g, 'TARGET', 24, 28, TGT, true); } });
      }
      steps.push(
        { ms: DRAG * 1000 + 400, cap: shelf
            ? 'Your band is already the right shelf type. <b>Drag the node</b>: up for gain, sideways for the corner frequency.'
            : 'Your EQ starts flat. <b>Drag the node</b>: up and down sets the gain, left and right the frequency.',
          audio: Patch.eqLive(userAt),
          draw(g, W, H, p, ms) { const u = userAt(ms / 1000); grid(g, W, H); plot(g, W, H, [u], G.accent2); node(g, W, H, u, G.accent2); tag(g, 'MY EQ', 24, 28, G.accent2, true); } },
        { ms: 5000, cap: 'Flip between <b>TARGET</b> and <b>MY EQ</b> (Space). When they sound the same, you’ve matched it.', audio: Patch.abSwap([T], [UF], 1250),
          draw(g, W, H, p, ms) { const t = Math.floor(ms / 1250) % 2 === 0; grid(g, W, H); plot(g, W, H, [UF], G.accent2, t ? 0.35 : 1); node(g, W, H, UF, G.accent2); const w = tag(g, 'TARGET', 24, 28, TGT, t); tag(g, 'MY EQ', 30 + w, 28, G.accent2, !t); } },
        { ms: 4000, cap: '<b>Check Answer</b> reveals the target. Frequency counts most (70%), gain the rest. Then press <b>Next round</b>.', audio: Patch.eq([T]),
          draw(g, W, H, p) { grid(g, W, H); plot(g, W, H, [T], TGT); plot(g, W, H, [UF], G.accent2); node(g, W, H, UF, G.accent2); if (p > 0.2) tag(g, 'Score 93', W - 100, 28, '#8fbf7f', true); } });
      return steps;
    },

    'level-logic': (G) => {
      const S = [3, 6, 9, 12], L = S.map(v => '+' + v), MY = 9;
      const NOTES = { 3: '<b>+3 dB</b>: just noticeable.', 6: '<b>+6 dB</b>: clearly louder.', 9: '<b>+9 dB</b>: a big jump.', 12: '<b>+12 dB</b>: more than twice as loud to most ears.' };
      const meters = (g, W, H, db, isB, showB) => {
        const top = 16, bot = H - 74, mh = bot - top, cx = W / 2;
        [['A', 0, cx - 70], ['B', db, cx + 30]].forEach(([n, v, x]) => {
          const on = (n === 'B') === isB, lvl = 0.42 + v / 12 * 0.5, hide = n === 'B' && !showB;
          g.fillStyle = 'rgba(236,230,211,0.05)'; roundRect(g, x, top, 40, mh, 6); g.fill();
          g.fillStyle = hide ? 'rgba(236,230,211,0.12)' : rgba(on ? G.accent2 : GREY, on ? 0.9 : 0.45);
          const h = mh * (hide ? 0.42 : lvl); roundRect(g, x, bot - h, 40, h, 6); g.fill();
          if (hide) label(g, '?', x + 20, bot - h - 14, G.accent2, 18, 'center', '600');
          label(g, n, x - 14, top + 10, on ? '#ece6d3' : GREY, 13, 'center', '600');
        });
      };
      const pad = (g, W, H, hi, st) => pads(g, W, H, L, hi, st, G.accent, G.accent2);
      const P = 650;
      return [
        { ms: 4000, cap: '<b>A</b> is the original. <b>B</b> is the same sound turned up. Flip between them with Space or D.', audio: Patch.levelAB(6, 1000),
          draw(g, W, H, p, ms) { meters(g, W, H, 6, Math.floor(ms / 1000) % 2 === 1, true); pad(g, W, H, -1); } },
        ...S.map((v, i) => ({ ms: 2600, cap: NOTES[v], audio: Patch.levelAB(v, P),
          draw(g, W, H, p, ms) { meters(g, W, H, v, Math.floor(ms / P) % 2 === 1, true); pad(g, W, H, i); } })),
        { ms: 5000, cap: 'Now a mystery change. <b>How much louder is B?</b>', audio: Patch.levelAB(MY, 1000),
          draw(g, W, H, p, ms) { meters(g, W, H, MY, Math.floor(ms / 1000) % 2 === 1, false); pad(g, W, H, -1); } },
        { ms: 3400, cap: `That was <b>+${MY} dB</b>. Click the matching pad to answer.`, audio: Patch.levelAB(MY, 1000),
          draw(g, W, H, p, ms) { meters(g, W, H, MY, Math.floor(ms / 1000) % 2 === 1, true); pad(g, W, H, S.indexOf(MY), 'ok'); } },
      ];
    },

    'spatial': (G) => {
      const field = (g, W, H) => {
        const x0 = 30, x1 = W - 30, y = H / 2 + 6;
        g.strokeStyle = 'rgba(236,230,211,0.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
        for (let i = 0; i <= 8; i++) { const x = x0 + (x1 - x0) * i / 8; g.strokeStyle = i === 4 ? 'rgba(236,230,211,0.35)' : 'rgba(236,230,211,0.12)'; g.beginPath(); g.moveTo(x, y - (i === 4 ? 12 : 6)); g.lineTo(x, y + (i === 4 ? 12 : 6)); g.stroke(); }
        label(g, 'L', x0, y + 30, 'rgba(236,230,211,0.45)', 12, 'center', '600'); label(g, 'C', (x0 + x1) / 2, y + 30, 'rgba(236,230,211,0.45)', 12, 'center', '600'); label(g, 'R', x1, y + 30, 'rgba(236,230,211,0.45)', 12, 'center', '600');
        return v => x0 + (v + 1) / 2 * (x1 - x0);
      };
      const source = (g, x, y, color) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, 34); gr.addColorStop(0, rgba(color, 0.55)); gr.addColorStop(1, rgba(color, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, 34, 0, Math.PI * 2); g.fill();
        g.fillStyle = color; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
      };
      const spread = (g, X, w, y, color) => { // a band from -w to +w
        const a = X(-w), b = X(w), gr = g.createLinearGradient(a - 8, 0, b + 8, 0);
        gr.addColorStop(0, rgba(color, 0.15)); gr.addColorStop(0.5, rgba(color, 0.6)); gr.addColorStop(1, rgba(color, 0.15));
        g.fillStyle = gr; roundRect(g, a - 8, y - 16, b - a + 16, 32, 16); g.fill();
        g.fillStyle = color; g.beginPath(); g.arc(X(0), y, 5, 0, Math.PI * 2); g.fill();
      };
      const handle = (g, x, y, color) => { g.fillStyle = color; g.strokeStyle = '#0a0d0b'; g.lineWidth = 2; roundRect(g, x - 7, y - 16, 14, 32, 4); g.fill(); g.stroke(); };
      const Y = H => H / 2 + 6;

      if (G.params.mode === 'width') {
        const TW = 0.7, GW = 0.6, breathe = t => 0.5 - 0.5 * Math.cos(t * 1.4);
        return [
          { ms: 4500, cap: '<b>Width</b> is how spread out a sound is: from <b>mono</b> (a single point in the center) to <b>full stereo</b>.', audio: Patch.width(breathe),
            draw(g, W, H, p, ms) { const X = field(g, W, H), v = breathe(ms / 1000); spread(g, X, v, Y(H), G.accent2); label(g, Math.round(v * 100) + '% wide', W / 2, 26, G.accent2, 12, 'center', '600'); } },
          { ms: 4600, cap: 'Each round has its own width. Toggle <b>MONO REF</b> (Space or D) to compare against a mono version.', audio: Patch.width(t => Math.floor(t / 1.15) % 2 === 0 ? TW : 0),
            draw(g, W, H, p, ms) { const X = field(g, W, H), m = Math.floor(ms / 1150) % 2 === 1; spread(g, X, m ? 0 : TW, Y(H), m ? GREY : G.accent2); const w = tag(g, 'WIDE', 24, 24, G.accent2, !m); tag(g, 'MONO REF', 30 + w, 24, GREY, m); } },
          { ms: 3400, cap: '<b>Drag the handles</b> or click the field to set how wide you hear it.', audio: Patch.width(() => TW),
            draw(g, W, H, p) { const X = field(g, W, H), v = GW * ease(Math.min(1, p * 1.6)); g.fillStyle = rgba(G.accent, 0.3); g.fillRect(X(-v), Y(H) - 3, X(v) - X(-v), 6); handle(g, X(-v), Y(H), G.accent2); handle(g, X(v), Y(H), G.accent2); label(g, `Your answer: ${Math.round(v * 100)}%`, W / 2, Y(H) - 32, G.accent2, 10, 'center'); } },
          { ms: 3800, cap: 'The target is revealed. <b>The closer you are, the more points</b> you score.', audio: Patch.width(() => TW),
            draw(g, W, H, p) { const X = field(g, W, H); spread(g, X, TW, Y(H), TGT); handle(g, X(-GW), Y(H), G.accent2); handle(g, X(GW), Y(H), G.accent2); label(g, 'Target 70%', W / 2, Y(H) - 32, TGT, 10, 'center'); if (p > 0.2) tag(g, '+92 pts', W - 92, 24, '#8fbf7f', true); } },
        ];
      }

      const TARGET = -0.6, GUESS = -0.5, sweep = t => Math.sin(t * 1.6);
      return [
        { ms: 4200, cap: 'A sound can sit anywhere between your <b>left</b> and <b>right</b> speakers. Headphones help.', audio: Patch.pan(sweep),
          draw(g, W, H, p, ms) { const X = field(g, W, H); source(g, X(sweep(ms / 1000)), Y(H), G.accent2); } },
        { ms: 4600, cap: 'Each round it’s panned somewhere. Toggle <b>CENTER</b> (Space or D) to compare against the middle.', audio: Patch.pan(t => Math.floor(t / 1.15) % 2 === 0 ? TARGET : 0),
          draw(g, W, H, p, ms) { const X = field(g, W, H), c = Math.floor(ms / 1150) % 2 === 1; source(g, X(c ? 0 : TARGET), Y(H), c ? GREY : G.accent2); const w = tag(g, 'PANNED', 24, 24, G.accent2, !c); tag(g, 'CENTER', 30 + w, 24, GREY, c); } },
        { ms: 3400, cap: '<b>Drag the handle</b> or click the field where you hear the sound.', audio: Patch.pan(() => TARGET),
          draw(g, W, H, p) { const X = field(g, W, H); const v = GUESS * ease(Math.min(1, p * 1.6)); handle(g, X(v), Y(H), G.accent2); label(g, 'Your answer', X(v), Y(H) - 30, G.accent2, 10, 'center'); } },
        { ms: 3800, cap: 'The target is revealed. <b>The closer you are, the more points</b> you score.', audio: Patch.pan(() => TARGET),
          draw(g, W, H, p) { const X = field(g, W, H); source(g, X(TARGET), Y(H), TGT); handle(g, X(GUESS), Y(H), G.accent2); label(g, 'Target L 60', X(TARGET), Y(H) - 36, TGT, 10, 'center'); if (p > 0.2) tag(g, '+92 pts', W - 92, 24, '#8fbf7f', true); } },
      ];
    },
  };

  // ── Demos for Freq Hunter, Quick Compress and Compressor ────────────────
  Object.assign(DEMOS, {
    'freq-hunter': (G) => {
      const q = G.params.q || 2, FMIN = 63, FMAX = 16000;
      const box = (W, H) => ({ x0: 44, y0: 10, w: W - 60, h: H - 34 });
      const radar = (g, W, H) => {
        const b = box(W, H);
        g.fillStyle = 'rgba(91,171,148,0.04)'; roundRect(g, b.x0, b.y0, b.w, b.h, 8); g.fill();
        g.strokeStyle = 'rgba(91,171,148,0.14)'; g.lineWidth = 1;
        [125, 500, 2000, 8000].forEach(f => { const y = b.y0 + b.h - (Math.log10(f) - Math.log10(FMIN)) / (Math.log10(FMAX) - Math.log10(FMIN)) * b.h; g.beginPath(); g.moveTo(b.x0, y); g.lineTo(b.x0 + b.w, y); g.stroke(); label(g, f >= 1000 ? f / 1000 + 'k' : String(f), b.x0 - 6, y, 'rgba(236,230,211,0.35)', 9, 'right'); });
        [0.25, 0.5, 0.75].forEach(p => { g.strokeStyle = p === 0.5 ? 'rgba(91,171,148,0.3)' : 'rgba(91,171,148,0.12)'; g.beginPath(); g.moveTo(b.x0 + b.w * p, b.y0); g.lineTo(b.x0 + b.w * p, b.y0 + b.h); g.stroke(); });
        ['L', 'C', 'R'].forEach((t, i) => label(g, t, b.x0 + b.w * i / 2, b.y0 + b.h + 13, 'rgba(236,230,211,0.45)', 11, 'center', '600'));
        return { X: pan => b.x0 + (pan + 1) / 2 * b.w, Y: f => b.y0 + b.h - (Math.log10(f) - Math.log10(FMIN)) / (Math.log10(FMAX) - Math.log10(FMIN)) * b.h, b };
      };
      const blob = (g, x, y, color, ms) => {
        const r = 30 + 4 * Math.sin((ms || 0) / 160), gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, rgba(color, 0.7)); gr.addColorStop(1, rgba(color, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = color; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
      };
      const cross = (g, x, y, color) => { g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.moveTo(x - 15, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y + 15); g.stroke(); };
      const tri = t => 0.5 - 0.5 * Math.cos(t * 1.25);
      const T = { freq: 500, pan: 0.6 }, GS = { freq: 620, pan: 0.48 };
      return [
        { ms: 4000, cap: 'Each round, one <b>slice of the sound</b> (a band-pass filter) plays from somewhere in the stereo field.', audio: Patch.bandPan(() => ({ freq: 2000, pan: -0.5, q })),
          draw(g, W, H, p, ms) { const R = radar(g, W, H); blob(g, R.X(-0.5), R.Y(2000), G.accent2, ms); } },
        { ms: 5000, cap: '<b>Up and down is pitch</b>: boomy slices sit low on the radar, hissy ones up top.', audio: Patch.bandPan(t => ({ freq: lerpLog(125, 8000, tri(t)), pan: 0, q })),
          draw(g, W, H, p, ms) { const R = radar(g, W, H), f = lerpLog(125, 8000, tri(ms / 1000)); blob(g, R.X(0), R.Y(f), G.accent2, ms); label(g, f >= 1000 ? (f / 1000).toFixed(1) + ' kHz' : Math.round(f) + ' Hz', R.X(0) + 40, R.Y(f), G.accent2, 11, 'left', '600'); } },
        { ms: 4200, cap: '<b>Left and right is pan</b>: where it sits between your speakers.', audio: Patch.bandPan(t => ({ freq: 1000, pan: Math.sin(t * 1.6), q })),
          draw(g, W, H, p, ms) { const R = radar(g, W, H); blob(g, R.X(Math.sin(ms / 1000 * 1.6)), R.Y(1000), G.accent2, ms); } },
        { ms: 5000, cap: 'Toggle <b>DRY</b> (Space or D) to hear the full, centered sound for comparison.', audio: Patch.bandPan(t => ({ ...T, q, dry: Math.floor(t / 1.25) % 2 === 1 })),
          draw(g, W, H, p, ms) { const R = radar(g, W, H), dry = Math.floor(ms / 1250) % 2 === 1; if (dry) { g.fillStyle = 'rgba(143,153,139,0.16)'; roundRect(g, R.b.x0, R.b.y0, R.b.w, R.b.h, 8); g.fill(); } else blob(g, R.X(T.pan), R.Y(T.freq), G.accent2, ms); const w = tag(g, 'SLICE', R.b.x0 + 8, R.b.y0 + 16, G.accent2, !dry); tag(g, 'DRY', R.b.x0 + 14 + w, R.b.y0 + 16, GREY, dry); } },
        { ms: 3600, cap: '<b>Click the radar</b> where you hear it: height for pitch, left/right for pan.', audio: Patch.bandPan(() => ({ ...T, q })),
          draw(g, W, H, p, ms) { const R = radar(g, W, H), k = ease(Math.min(1, p * 1.5)); label(g, '?', R.X(0), R.Y(1000), G.accent2, 30, 'center', '600'); cross(g, lerp(R.X(-0.2), R.X(GS.pan), k), lerp(R.Y(4000), R.Y(GS.freq), k), G.accent2); } },
        { ms: 3800, cap: 'The target appears. <b>The closer you are in pitch and pan, the more points.</b>', audio: Patch.bandPan(() => ({ ...T, q })),
          draw(g, W, H, p, ms) { const R = radar(g, W, H); blob(g, R.X(T.pan), R.Y(T.freq), TGT, ms); cross(g, R.X(GS.pan), R.Y(GS.freq), G.accent2); if (p > 0.2) tag(g, '+88 pts', R.b.x0 + R.b.w - 80, R.b.y0 + 16, '#8fbf7f', true); } },
      ];
    },

    'quick-compress': (G) => {
      const S = { threshold: -30, ratio: 20, knee: 2, attack: 3, release: 50 };
      const strip = (g, W, H, s, color, ms) => hitsWave(g, 16, 34, W - 32, H - 50, s, color, ms / 1000);
      return [
        { ms: 4200, cap: 'These pink-noise hits are the <b>DRY</b> signal: sharp peaks that die away fast.', audio: Patch.matched(S, 'dry'),
          draw(g, W, H, p, ms) { strip(g, W, H, null, GREY, ms); tag(g, 'DRY', 16, 18, GREY, true); } },
        { ms: 4800, cap: '<b>Compressed</b> hard (20:1): the peaks get squashed, so hits sound flatter and their tails hang on longer.', audio: Patch.matched(S, 'comp'),
          draw(g, W, H, p, ms) { strip(g, W, H, S, G.accent2, ms); tag(g, 'COMPRESSED', 16, 18, G.accent2, true); } },
        { ms: 6000, cap: 'Each round plays <b>A</b> and <b>B</b> at the same loudness. One is dry, one is compressed. Flip with Space or D.', audio: Patch.matched(S, 'ab', 1500),
          draw(g, W, H, p, ms) { const b = Math.floor(ms / 1500) % 2 === 1; strip(g, W, H, b ? S : null, b ? G.accent2 : GREY, ms); const w = tag(g, 'A', 16, 18, G.accent2, !b); tag(g, 'B', 22 + w, 18, G.accent2, b); } },
        { ms: 3800, cap: '<b>B</b> had the flatter, squashed hits, so B is compressed. Click A or B to answer.', audio: Patch.matched(S, 'comp'),
          draw(g, W, H, p, ms) { const hh = (H - 30) / 2; hitsWave(g, 46, 10, W - 62, hh - 6, null, GREY); hitsWave(g, 46, 18 + hh, W - 62, hh - 6, S, '#8fbf7f', ms / 1000); label(g, 'A', 24, 10 + hh / 2, GREY, 15, 'center', '600'); label(g, 'B', 24, 18 + hh * 1.5, '#8fbf7f', 15, 'center', '600'); if (p > 0.15) check(g, W - 30, 18 + hh * 1.5 - hh / 2 + 14, true); } },
      ];
    },

    'compressor': (G) => {
      const P = G.params, mk = s => ({ ...s, makeup: autoMakeup(s) });
      const tri = t => 0.5 - 0.5 * Math.cos(t * 1.15);
      if (P.difficulty === 'custom') { // Ratio only
        const base = { threshold: -30, knee: 6, attack: 5, release: 80 };
        const T = mk({ ...base, ratio: 8 }), U = { ...T, ratio: 3 }, UF = { ...T, ratio: 6 };
        const r2 = mk({ ...base, ratio: 2 }), r20 = mk({ ...base, ratio: 20 });
        const sweepR = t => lerpLog(1.5, 20, tri(t));
        return [
          { ms: 4200, cap: 'The <b>ratio</b> sets how hard the compressor pushes back above the threshold. <b>2:1</b> is gentle…', audio: Patch.comp(() => r2),
            draw(g, W, H) { transferPlot(g, W, H, [{ s: r2, color: G.accent2, thr: true }]); tag(g, '2:1', W - 60, 22, G.accent2, true); } },
          { ms: 4200, cap: '…and <b>20:1</b> is close to a brick wall: peaks barely get past the threshold.', audio: Patch.comp(() => r20),
            draw(g, W, H) { transferPlot(g, W, H, [{ s: r20, color: G.accent2, thr: true }]); tag(g, '20:1', W - 66, 22, G.accent2, true); } },
          { ms: 5500, cap: 'Listen as the ratio sweeps from <b>1.5:1</b> up to <b>20:1</b> and back.', audio: Patch.comp(t => mk({ ...base, ratio: sweepR(t) })),
            draw(g, W, H, p, ms) { const r = sweepR(ms / 1000); transferPlot(g, W, H, [{ s: mk({ ...base, ratio: r }), color: G.accent2, thr: true }]); tag(g, r.toFixed(1) + ':1', W - 70, 22, G.accent2, true); } },
          { ms: 5000, cap: 'Only the ratio is unlocked: threshold and makeup already match. Flip <b>TARGET</b> / <b>MY COMP</b> (Space).', audio: Patch.compSwap(T, U, 1250),
            draw(g, W, H, p, ms) { const t = Math.floor(ms / 1250) % 2 === 0; transferPlot(g, W, H, [{ s: U, color: G.accent2, alpha: t ? 0.35 : 1, thr: true }]); const w = tag(g, 'TARGET', W - 150, 22, TGT, t); tag(g, 'MY COMP', W - 144 + w, 22, G.accent2, !t); } },
          { ms: 4200, cap: 'Turn the ratio until they match, then <b>Check Match</b> to see the target curve and press <b>Next round</b>.', audio: Patch.comp(() => UF),
            draw(g, W, H, p) { transferPlot(g, W, H, [{ s: T, color: TGT }, { s: UF, color: G.accent2 }]); if (p > 0.2) tag(g, 'Score 90', W - 90, 22, '#8fbf7f', true); } },
        ];
      }
      // Threshold + makeup (ratio locked at 4:1 or more)
      const base = { ratio: 6, knee: 6, attack: 5, release: 80 };
      const T = mk({ ...base, threshold: -28 }), U = { ...base, threshold: -20, makeup: 0 }, UF = { ...base, threshold: -26, makeup: T.makeup - 0.5 };
      const sweepT = t => lerp(-10, -40, tri(t));
      return [
        { ms: 4500, cap: 'A compressor turns down everything above its <b>threshold</b>. Here the ratio is 6:1.', audio: Patch.comp(() => T),
          draw(g, W, H) { transferPlot(g, W, H, [{ s: { ...T, makeup: 0 }, color: G.accent2, thr: true }]); } },
        { ms: 5500, cap: '<b>Lower the threshold</b> and more of the sound gets squashed. Listen as it sweeps from −10 to −40 dB.', audio: Patch.comp(t => mk({ ...base, threshold: sweepT(t) })),
          draw(g, W, H, p, ms) { transferPlot(g, W, H, [{ s: { ...base, threshold: sweepT(ms / 1000), makeup: 0 }, color: G.accent2, thr: true }]); } },
        { ms: 4600, cap: '<b>Makeup</b> gain turns the result back up afterwards. Set it so your version is as loud as the target.', audio: Patch.comp(t => ({ ...T, makeup: T.makeup * ease(clamp01(t / 3)) })),
          draw(g, W, H, p, ms) { const m = T.makeup * ease(clamp01(ms / 3000)); transferPlot(g, W, H, [{ s: { ...T, makeup: m }, color: G.accent2, thr: true }]); tag(g, `MAKEUP +${m.toFixed(1)} dB`, W - 150, 22, G.accent2, true); } },
        { ms: 5000, cap: 'Flip <b>TARGET</b> / <b>MY COMP</b> (Space) and adjust until they sound the same.', audio: Patch.compSwap(T, U, 1250),
          draw(g, W, H, p, ms) { const t = Math.floor(ms / 1250) % 2 === 0; transferPlot(g, W, H, [{ s: U, color: G.accent2, alpha: t ? 0.35 : 1, thr: true }]); const w = tag(g, 'TARGET', W - 150, 22, TGT, t); tag(g, 'MY COMP', W - 144 + w, 22, G.accent2, !t); } },
        { ms: 4400, cap: '<b>Check Match</b> reveals the target curve. The ratio is locked at 4:1 or higher, so the threshold does most of the work.', audio: Patch.comp(() => UF),
          draw(g, W, H, p) { transferPlot(g, W, H, [{ s: T, color: TGT }, { s: UF, color: G.accent2 }]); if (p > 0.2) tag(g, 'Score 91', W - 90, 22, '#8fbf7f', true); } },
      ];
    },
  });

  // ── In-game attach ──────────────────────────────────────────────────────
  function isDailyMode() { try { return new URLSearchParams(location.search).get('daily') === '1'; } catch (e) { return false; } }

  /**
   * cfg = {
   *   gameId,                  // key in GAMES
   *   roundFn: 'newRound',     // global function that starts a round
   *   answerFns: ['submitAnswer'],
   *   skipFns:   ['skipRound'],  // count as a miss
   *   getScore(), getStreak(), getRounds(), isAnswered(),
   *   lock(params, drill),     // apply the drill's locked settings
   *   lockSelectors: [...], hideSelectors: [...],
   *   ready(),                 // optional promise awaited before start (e.g. loop list)
   *   beforeRound(),           // optional, runs before every round
   *   afterAnswer(info),       // optional, after each answer: { round, rounds, last }
   *   start(),                 // begin round 1 (called from a user click)
   *   stop(),                  // silence the game's audio
   * }
   */
  function attach(cfg) {
    if (!isDailyMode()) return null;
    const state = load();
    const todays = plan(state);
    const G = todays.find(d => d.game === cfg.gameId);
    if (!G) { location.replace('/daily/'); return null; } // not in today's plan
    injectCSS();
    const gIdx = todays.indexOf(G);
    const results = []; // [{correct, points}]
    let finished = false;

    try { cfg.lock && cfg.lock(G.params, G); } catch (e) { console.warn('[Daily] lock failed', e); }
    (cfg.lockSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => { el.classList.add('dt-locked'); el.setAttribute('aria-disabled', 'true'); el.title = 'Locked during Daily Training'; }));
    (cfg.hideSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => el.classList.add('dt-hidden')));

    // HUD strip
    const hud = document.createElement('div');
    hud.className = 'dt-hud'; setAccentVars(hud, G);
    hud.innerHTML = `<span class="dt-hud-tag">Daily ${TRACK.name} · ${gIdx + 1}/${todays.length}</span>
      <span class="dt-hud-game">${esc(G.variant)} · ${esc(G.settings)}</span>
      <span class="dt-hud-dots">${Array.from({ length: G.rounds }, () => '<span class="dt-dot"></span>').join('')}</span>
      <a class="dt-hud-exit" href="/daily/">Exit</a>`;
    const bar = document.querySelector('.game-bar');
    if (bar && bar.parentNode) bar.parentNode.insertBefore(hud, bar.nextSibling); else document.body.prepend(hud);
    const dots = [...hud.querySelectorAll('.dt-dot')];
    function paintDots() { dots.forEach((d, i) => { d.className = 'dt-dot' + (results[i] ? (results[i].correct ? ' c' : ' w') : (i === results.length && !finished ? ' cur' : '')); }); }
    paintDots();

    // Wrap answer + skip functions to record results
    const wrap = (name, isSkip) => {
      const orig = window[name];
      if (typeof orig !== 'function') return;
      window[name] = function () {
        if (finished || results.length >= G.rounds) return;
        const s0 = cfg.getScore(), r0 = cfg.getRounds();
        lastRound = null;
        const ret = orig.apply(this, arguments);
        const resolved = cfg.isAnswered ? cfg.isAnswered() : true;
        if (resolved && r0 > results.length) {
          // Use the weighted round score the game reports (ss:round), so the
          // Daily total doesn't depend on the "weighted scoring" display toggle
          // and is the same for everyone on the leaderboard. Fall back to the
          // on-screen score change if a game didn't report one.
          const reported = lastRound && Number.isFinite(lastRound.roundScore) ? lastRound.roundScore : null;
          const points = Math.max(0, reported !== null ? reported : cfg.getScore() - s0);
          const correct = !isSkip && cfg.getStreak() > 0;
          results.push({ correct, points });
          paintDots();
          try { cfg.afterAnswer && cfg.afterAnswer({ round: results.length, rounds: G.rounds, last: results.length >= G.rounds }); } catch (e) {}
        }
        return ret;
      };
    };
    let lastRound = null;
    document.addEventListener('ss:round', e => { lastRound = e.detail || null; });
    (cfg.answerFns || ['submitAnswer']).forEach(n => wrap(n, false));
    (cfg.skipFns || []).forEach(n => wrap(n, true));

    // Wrap round function: after the last round, show results instead
    const roundName = cfg.roundFn || 'newRound';
    const origRound = window[roundName];
    window[roundName] = function () {
      if (finished) return;
      if (results.length >= G.rounds) { finish(); return; }
      try { cfg.beforeRound && cfg.beforeRound(); } catch (e) {}
      return origRound.apply(this, arguments);
    };

    function finish() {
      if (finished) return;
      finished = true;
      try { cfg.stop && cfg.stop(); } catch (e) {}
      paintDots();
      const correct = results.filter(r => r.correct).length;
      const score = results.reduce((a, r) => a + r.points, 0);
      const { state, justCompleted } = recordDrill(G.id, { correct, total: results.length, score, rounds: results.map(r => r.correct) });
      showResult(G, { correct, score }, state, justCompleted);
    }

    const ready = Promise.resolve(cfg.ready ? cfg.ready() : null).catch(() => {});
    showIntro(G, gIdx, todays.length, ready, () => { try { cfg.start(); } catch (e) { console.error(e); } });
    return { finish, results, drill: G };
  }

  function showIntro(G, gIdx, n, ready, onStart) {
    const ov = document.createElement('div');
    ov.className = 'dt-overlay'; setAccentVars(ov, G);
    ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dtTitle">
      <div class="dt-eyebrow">Daily Training · ${TRACK.name} · ${gIdx + 1} of ${n}</div>
      <h2 class="dt-title" id="dtTitle">${esc(G.name)}<small>${esc(G.variant)}</small></h2>
      <p class="dt-sub">${esc(G.blurb)}</p>
      <div class="dt-chips"><span class="dt-chip">${G.rounds} rounds</span>${G.settings.split(' · ').map(s => `<span class="dt-chip">${esc(s)}</span>`).join('')}</div>
      <div class="dt-stage"><canvas></canvas><div class="dt-caption"></div><div class="dt-progress"></div></div>
      <div class="dt-actions">
        <button class="dt-btn primary" data-act="demo">&#9654; Play demo</button>
        <button class="dt-btn" data-act="start">Start game</button>
        <a class="dt-link" href="/daily/">Back</a>
      </div>
      <div class="dt-hint">The demo uses pink noise; each round plays a random loop. Settings are locked for Daily Training.</div>
    </div>`;
    document.body.appendChild(ov);
    const demoBtn = ov.querySelector('[data-act="demo"]'), startBtn = ov.querySelector('[data-act="start"]');
    const player = DemoPlayer(DEMOS[G.demo] ? DEMOS[G.demo](G) : [], ov.querySelector('canvas'), ov.querySelector('.dt-caption'), ov.querySelector('.dt-progress'));
    demoBtn.innerHTML = `&#9654; Play demo <span style="opacity:.65;font-weight:400">${Math.round(player.total / 1000)}s</span>`;
    const promote = () => { demoBtn.classList.remove('primary'); demoBtn.innerHTML = '&#8635; Replay demo'; startBtn.classList.add('primary'); startBtn.innerHTML = 'Start game &rarr;'; startBtn.focus(); };
    demoBtn.addEventListener('click', () => {
      demoBtn.innerHTML = '&#9632; Stop demo';
      if (player.playing) { player.stop(false); promote(); return; }
      player.play(promote);
    });
    startBtn.addEventListener('click', async () => {
      player.destroy();
      startBtn.disabled = true; startBtn.textContent = 'Loading…';
      await Promise.race([ready, new Promise(r => setTimeout(r, 4000))]);
      ov.remove(); onStart();
    });
  }

  function showResult(G, r, state, justCompleted) {
    const todays = plan(state), next = nextDrill(state), t = totals(state);
    const ov = document.createElement('div');
    ov.className = 'dt-overlay'; setAccentVars(ov, G);
    const roundsHtml = (state.results[G.id].rounds || []).map(c => `<span class="dt-dot ${c ? 'c' : 'w'}"></span>`).join('');
    let body, actions;
    if (next) {
      body = `<p class="dt-sub">Next up: <b style="color:var(--text)">${esc(next.name)}</b> &middot; ${esc(next.variant)} &middot; ${esc(next.skill)}</p>`;
      actions = `<a class="dt-btn primary" href="${gameUrl(next)}">Continue &rarr;</a><a class="dt-link" href="/daily/">Daily Training overview</a>`;
    } else {
      const streak = currentStreak(state);
      body = `<p class="dt-sub">${justCompleted ? 'All three done. Nice work. Tomorrow brings a new mix, so come back to keep your streak going.' : 'All three done for today.'}</p>
        <div class="dt-session">
          <div><b>${t.score}</b><small>Today's score</small></div>
          <div><b>${t.correct}/${t.total}</b><small>Correct</small></div>
          <div><b>${streak}</b><small>Day streak</small></div>
        </div>`;
      actions = `<a class="dt-btn primary" href="/daily/">See today's results &rarr;</a><a class="dt-link" href="${G.path}">Keep playing ${esc(G.name)}</a>`;
    }
    ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true">
      <div class="dt-eyebrow">${next ? `${todays.indexOf(G) + 1} of ${todays.length} complete` : 'Daily Training complete'}</div>
      <h2 class="dt-title">${esc(G.name)}<small>${esc(G.variant)}</small></h2>
      <div class="dt-result-score"><span class="dt-big">${r.score}</span><span class="dt-big-lbl">points &middot; ${r.correct}/${G.rounds} correct</span></div>
      <div class="dt-rounds">${roundsHtml}</div>
      ${body}
      <div class="dt-actions">${actions}</div>
    </div>`;
    document.body.appendChild(ov);
    const p = ov.querySelector('.dt-btn.primary'); if (p) p.focus();
  }

  window.DailyTraining = {
    TRACK, GAMES, LIBRARY, load, plan, planIdsFor, currentStreak, isComplete, nextDrill, totals, gameUrl, isDailyMode, attach, today,
  };
})();
