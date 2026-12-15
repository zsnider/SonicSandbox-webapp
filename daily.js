/*
 * SonicSandbox — Daily Training
 * =============================
 * A fixed, short session of 3 games with locked, beginner-friendly settings.
 *
 *   /daily/                      hub: today's games, progress, streak
 *   /<game>/?daily=1             a game in Daily Training mode
 *
 * Each game page calls DailyTraining.attach({...}) with a small adapter
 * (see the bottom of quick-eq, freq-quiz and spatial-specialist index.html).
 * Progress is kept in localStorage; finishing the whole session also saves a
 * 'daily-training' row through SonicSandbox.saveScore when signed in.
 */
(function () {
  'use strict';

  // ── The plan ────────────────────────────────────────────────────────────
  // Edit this list to change today's games, round counts or descriptions.
  // This is the Audio Processing track. A Music Theory track can reuse the
  // same engine later with its own PLAN and storage key.
  const TRACK = { id: 'audio', name: 'Audio Processing' };
  const PLAN = [
    {
      id: 'quick-eq', name: 'Quick EQ', path: '/quick-eq/', rounds: 5,
      accent: '#7c8fb0', accent2: '#a3b3cd',
      skill: 'EQ recognition',
      settings: '1 band · Easy · Loops',
      blurb: 'Two EQ curves, one sound. Pick the curve you hear.',
    },
    {
      id: 'freq-quiz', name: 'Freq Quiz', path: '/freq-quiz/', rounds: 5,
      accent: '#4fa3a5', accent2: '#7fc6c4',
      skill: 'Frequency recognition',
      settings: '+12 dB boost · 125, 500, 2k, 8k',
      blurb: 'One band is boosted. Name the frequency.',
    },
    {
      id: 'spatial-specialist', name: 'Spatial Specialist', path: '/spatial-specialist/', rounds: 5,
      accent: '#8f7fc0', accent2: '#b4a8dc',
      skill: 'Stereo placement',
      settings: 'Panning · Loops',
      blurb: 'Find where the sound sits between left and right.',
    },
  ];

  const KEY = 'ss_daily_v1';

  // ── Dates (local time) ──────────────────────────────────────────────────
  function dayStr(d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }
  function today() { return dayStr(new Date()); }
  function yesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); }

  // ── Storage ─────────────────────────────────────────────────────────────
  function blank() { return { date: today(), results: {}, streak: 0, best: 0, lastDone: null, history: [] }; }
  function load() {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = blank();
    s.results = s.results || {}; s.history = s.history || [];
    if (s.date !== today()) { s.date = today(); s.results = {}; }
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  function currentStreak(s) {
    s = s || load();
    return (s.lastDone === today() || s.lastDone === yesterday()) ? (s.streak || 0) : 0;
  }
  function isComplete(s) { s = s || load(); return PLAN.every(g => s.results[g.id]); }
  function nextGame(s) { s = s || load(); return PLAN.find(g => !s.results[g.id]) || null; }
  function totals(s) {
    s = s || load();
    let score = 0, correct = 0, total = 0;
    PLAN.forEach(g => { const r = s.results[g.id]; if (r) { score += r.score; correct += r.correct; total += r.total; } });
    return { score, correct, total };
  }
  function gameUrl(g) { return g.path + '?daily=1'; }

  function recordGame(id, result) {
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
      s.history.push({ date: today(), score: t.score, correct: t.correct, total: t.total });
      s.history = s.history.slice(-60);
    }
    save(s);
    if (justCompleted) {
      const t = totals(s);
      try { if (window.SonicSandbox) SonicSandbox.saveScore({ game: 'daily-training', correct: true, roundScore: t.score }); } catch (e) {}
      try { if (window.umami) umami.track('daily-training-complete', { score: t.score, streak: s.streak }); } catch (e) {}
    }
    return { state: s, justCompleted };
  }

  // ── Styles (injected once) ──────────────────────────────────────────────
  const CSS = `
  .dt-hud{width:100%;display:flex;align-items:center;gap:14px;padding:8px 24px;background:color-mix(in srgb,var(--dt-accent) 10%,var(--surface,#161d18));border-bottom:1px solid color-mix(in srgb,var(--dt-accent) 30%,transparent);font-family:'DM Sans',sans-serif;font-size:12px;color:var(--text,#ece6d3);box-sizing:border-box}
  .dt-hud-tag{font-family:'DM Mono',monospace;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--dt-accent2)}
  .dt-hud-game{color:var(--muted,#8f998b)}
  .dt-hud-dots{display:flex;gap:6px;margin-left:auto;align-items:center}
  .dt-dot{width:10px;height:10px;border-radius:50%;border:1px solid var(--border2,rgba(236,230,211,.22));background:transparent;transition:all .2s}
  .dt-dot.cur{border-color:var(--dt-accent2);box-shadow:0 0 0 2px color-mix(in srgb,var(--dt-accent) 30%,transparent)}
  .dt-dot.c{background:var(--green,#8fbf7f);border-color:var(--green,#8fbf7f)}
  .dt-dot.w{background:var(--red,#e07b62);border-color:var(--red,#e07b62)}
  .dt-hud-exit{color:var(--muted,#8f998b);text-decoration:none;font-size:12px;margin-left:10px}
  .dt-hud-exit:hover{color:var(--text,#ece6d3)}
  .dt-locked{opacity:.38!important;pointer-events:none!important;filter:saturate(.5)}
  .dt-hidden{display:none!important}
  .dt-overlay{position:fixed;inset:0;z-index:9000;background:rgba(6,9,7,.78);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:'DM Sans',sans-serif;color:var(--text,#ece6d3);animation:dtFade .25s ease}
  @keyframes dtFade{from{opacity:0}to{opacity:1}}
  .dt-modal{width:100%;max-width:560px;background:var(--surface,#161d18);border:1px solid var(--border2,rgba(236,230,211,.22));border-radius:16px;padding:26px 26px 22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.7);max-height:calc(100vh - 40px);overflow:auto}
  .dt-eyebrow{font-family:'DM Mono',monospace;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:var(--dt-accent2);margin-bottom:8px}
  .dt-title{font-family:'Gloock',Georgia,serif;font-size:30px;line-height:1.1;margin:0 0 6px;font-weight:400}
  .dt-sub{font-size:13px;color:var(--muted,#8f998b);margin:0 0 16px}
  .dt-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
  .dt-chip{font-family:'DM Mono',monospace;font-size:11px;padding:4px 9px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-accent) 40%,transparent);color:var(--dt-accent2);background:color-mix(in srgb,var(--dt-accent) 10%,transparent)}
  .dt-stage{position:relative;background:var(--well,#0a0d0b);border:1px solid var(--border,rgba(236,230,211,.1));border-radius:12px;overflow:hidden}
  .dt-stage canvas{display:block;width:100%;height:210px}
  .dt-caption{min-height:44px;padding:12px 14px;font-size:14px;line-height:1.45;border-top:1px solid var(--border,rgba(236,230,211,.1));background:var(--surface2,#1e2720)}
  .dt-caption b{color:var(--dt-accent2);font-weight:600}
  .dt-progress{display:flex;gap:4px;padding:0 14px 12px;background:var(--surface2,#1e2720)}
  .dt-progress span{flex:1;height:3px;border-radius:2px;background:var(--border2,rgba(236,230,211,.22));overflow:hidden;position:relative}
  .dt-progress span i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--dt-accent2)}
  .dt-actions{display:flex;gap:10px;margin-top:18px;align-items:center;flex-wrap:wrap}
  .dt-btn{font-family:'DM Sans',sans-serif;font-size:14px;font-weight:600;border-radius:8px;padding:11px 20px;cursor:pointer;border:1px solid var(--border2,rgba(236,230,211,.22));background:transparent;color:var(--text,#ece6d3);text-decoration:none;display:inline-flex;align-items:center;gap:8px;transition:opacity .15s,border-color .15s}
  .dt-btn:hover{border-color:rgba(236,230,211,.4)}
  .dt-btn.primary{background:var(--dt-accent);border-color:var(--dt-accent);color:#101511}
  .dt-btn.primary:hover{opacity:.88}
  .dt-link{font-size:13px;color:var(--muted,#8f998b);background:none;border:none;cursor:pointer;text-decoration:underline;text-underline-offset:3px;margin-left:auto;font-family:inherit}
  .dt-link:hover{color:var(--text,#ece6d3)}
  .dt-hint{font-size:11px;color:var(--muted,#8f998b);margin-top:12px}
  .dt-result-score{display:flex;align-items:baseline;gap:14px;margin:6px 0 14px}
  .dt-big{font-family:'DM Mono',monospace;font-size:44px;font-weight:600;line-height:1;color:var(--dt-accent2)}
  .dt-big-lbl{font-size:12px;color:var(--muted,#8f998b);text-transform:uppercase;letter-spacing:.12em}
  .dt-rounds{display:flex;gap:8px;margin-bottom:14px}
  .dt-rounds .dt-dot{width:16px;height:16px}
  .dt-session{display:flex;gap:1px;background:var(--border,rgba(236,230,211,.1));border:1px solid var(--border,rgba(236,230,211,.1));border-radius:10px;overflow:hidden;margin-top:6px}
  .dt-session div{flex:1;background:var(--surface2,#1e2720);padding:10px 12px}
  .dt-session b{display:block;font-family:'DM Mono',monospace;font-size:18px;color:var(--text,#ece6d3)}
  .dt-session small{font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted,#8f998b)}
  @media (max-width:600px){.dt-hud{padding:8px 14px;gap:10px}.dt-hud-game{display:none}.dt-modal{padding:20px 18px 18px}.dt-title{font-size:25px}.dt-stage canvas{height:180px}}
  `;
  function injectCSS() {
    if (document.getElementById('dt-css')) return;
    const st = document.createElement('style'); st.id = 'dt-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  // While a Daily Training overlay is open, keep game keyboard shortcuts
  // (Space, Enter, 1–9…) from firing behind it. Default actions still run,
  // so Enter/Space on the overlay's own buttons keep working.
  window.addEventListener('keydown', e => {
    if (document.querySelector('.dt-overlay')) e.stopImmediatePropagation();
  }, true);
  function setAccentVars(el, g) { el.style.setProperty('--dt-accent', g.accent); el.style.setProperty('--dt-accent2', g.accent2); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // ── Filter math for demo drawings (RBJ cookbook, fs = 48 kHz) ───────────
  const FS = 48000;
  function biquad(type, f0, gain, Q) {
    const A = Math.pow(10, gain / 40), w0 = 2 * Math.PI * f0 / FS, cw = Math.cos(w0), sw = Math.sin(w0);
    const alpha = sw / (2 * Q);
    if (type === 'peaking') return { b: [1 + alpha * A, -2 * cw, 1 - alpha * A], a: [1 + alpha / A, -2 * cw, 1 - alpha / A] };
    const sq = 2 * Math.sqrt(A) * alpha;
    if (type === 'lowshelf') return {
      b: [A * ((A + 1) - (A - 1) * cw + sq), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sq)],
      a: [(A + 1) + (A - 1) * cw + sq, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sq] };
    return { // highshelf
      b: [A * ((A + 1) + (A - 1) * cw + sq), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sq)],
      a: [(A + 1) - (A - 1) * cw + sq, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sq] };
  }
  function magDB(c, f) {
    const w = 2 * Math.PI * f / FS;
    const nr = c.b[0] + c.b[1] * Math.cos(w) + c.b[2] * Math.cos(2 * w), ni = -(c.b[1] * Math.sin(w) + c.b[2] * Math.sin(2 * w));
    const dr = c.a[0] + c.a[1] * Math.cos(w) + c.a[2] * Math.cos(2 * w), di = -(c.a[1] * Math.sin(w) + c.a[2] * Math.sin(2 * w));
    return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
  }
  function responseDB(bands, f) { return bands.reduce((acc, b) => acc + magDB(biquad(b.type, b.freq, b.gain, b.Q || 0.8), f), 0); }

  // ── Drawing helpers ─────────────────────────────────────────────────────
  const LMIN = Math.log10(20), LMAX = Math.log10(20000);
  const fx = (f, x0, w) => x0 + (Math.log10(f) - LMIN) / (LMAX - LMIN) * w;
  function rgba(hex, a) { const h = hex.replace('#', ''); return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`; }
  function label(g, txt, x, y, color, size, align, font) {
    g.font = `${font || '500'} ${size || 11}px 'DM Mono', monospace`; g.fillStyle = color; g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillText(txt, x, y);
  }
  function eqGrid(g, x0, y0, w, h) {
    g.strokeStyle = 'rgba(236,230,211,0.06)'; g.lineWidth = 1;
    [100, 1000, 10000].forEach(f => { const x = fx(f, x0, w); g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + h); g.stroke(); });
    g.strokeStyle = 'rgba(236,230,211,0.12)'; g.beginPath(); g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); g.stroke();
    [[100, '100'], [1000, '1k'], [10000, '10k']].forEach(([f, t]) => label(g, t, fx(f, x0, w) + 4, y0 + h - 9, 'rgba(236,230,211,0.25)', 9));
  }
  function eqCurve(g, x0, y0, w, h, bands, color, alpha) {
    const range = 15, mid = y0 + h / 2;
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
    g.beginPath();
    for (let i = 0; i <= w; i += 2) {
      const f = Math.pow(10, LMIN + (i / w) * (LMAX - LMIN));
      const db = Math.max(-range, Math.min(range, responseDB(bands, f)));
      const y = mid - db / range * (h / 2 - 8);
      i === 0 ? g.moveTo(x0 + i, y) : g.lineTo(x0 + i, y);
    }
    g.strokeStyle = color; g.lineWidth = 2.2; g.stroke();
    g.lineTo(x0 + w, mid); g.lineTo(x0, mid); g.closePath();
    g.fillStyle = rgba(color, 0.14); g.fill();
    g.restore();
  }
  function tag(g, txt, x, y, color, filled) {
    g.font = `600 10px 'DM Mono', monospace`;
    const tw = g.measureText(txt).width + 14;
    g.fillStyle = filled ? color : rgba(color, 0.14); g.strokeStyle = rgba(color, 0.6); g.lineWidth = 1;
    roundRect(g, x, y - 10, tw, 20, 5); g.fill(); g.stroke();
    label(g, txt, x + 7, y, filled ? '#101511' : color, 10, 'left', '600');
    return tw;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function check(g, x, y, ok) {
    g.save(); g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = ok ? '#8fbf7f' : '#e07b62';
    g.beginPath(); if (ok) { g.moveTo(x - 7, y); g.lineTo(x - 2, y + 5); g.lineTo(x + 8, y - 6); } else { g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); }
    g.stroke(); g.restore();
  }
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  // ── Demo audio (own AudioContext, pink noise) ───────────────────────────
  function makePink(ac, secs) {
    const len = Math.ceil(ac.sampleRate * secs), buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    // Same noise in both channels so panning is clean (mono source)
    buf.getChannelData(1).set(buf.getChannelData(0));
    return buf;
  }
  function filt(ac, type, f, gain, Q) { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.gain.value = gain || 0; n.Q.value = Q || 0.8; return n; }

  // Audio "patch" helpers. Each returns a cleanup function.
  // A = { ac, bus (noise out), out (master gain) }
  const Patch = {
    dry(A) { A.bus.connect(A.out); return () => A.bus.disconnect(); },
    eq(bands) {
      return A => {
        const nodes = bands.map(b => filt(A.ac, b.type, b.freq, b.gain, b.Q));
        let head = A.bus; nodes.forEach(n => { head.connect(n); head = n; }); head.connect(A.out);
        return () => { A.bus.disconnect(); nodes.forEach(n => n.disconnect()); };
      };
    },
    // Alternate between processed (even slots) and dry (odd slots) every `period` ms
    abToggle(bands, period) {
      return A => {
        const wet = A.ac.createGain(), dry = A.ac.createGain();
        const nodes = bands.map(b => filt(A.ac, b.type, b.freq, b.gain, b.Q));
        let head = A.bus; nodes.forEach(n => { head.connect(n); head = n; }); head.connect(wet);
        A.bus.connect(dry); wet.connect(A.out); dry.connect(A.out);
        const t0 = A.ac.currentTime, p = period / 1000;
        for (let k = 0; k < 20; k++) {
          const t = t0 + k * p, on = k % 2 === 0;
          wet.gain.setTargetAtTime(on ? 1 : 0, t, 0.01); dry.gain.setTargetAtTime(on ? 0 : 1, t, 0.01);
        }
        return () => { A.bus.disconnect(); nodes.forEach(n => n.disconnect()); wet.disconnect(); dry.disconnect(); };
      };
    },
    pan(fn) { // fn(tSeconds) -> pan value, updated every 30 ms
      return A => {
        const p = A.ac.createStereoPanner(); A.bus.connect(p); p.connect(A.out);
        const start = performance.now();
        const tick = () => p.pan.setTargetAtTime(Math.max(-1, Math.min(1, fn((performance.now() - start) / 1000))), A.ac.currentTime, 0.02);
        tick(); const iv = setInterval(tick, 30);
        return () => { clearInterval(iv); A.bus.disconnect(); p.disconnect(); };
      };
    },
    sequence(items) { // [{ms, patch}] played back to back
      return A => {
        let cleanup = null, idx = 0, timer = null, alive = true;
        const run = () => {
          if (!alive || idx >= items.length) return;
          if (cleanup) cleanup();
          cleanup = items[idx].patch(A);
          timer = setTimeout(run, items[idx].ms); idx++;
        };
        run();
        return () => { alive = false; clearTimeout(timer); if (cleanup) cleanup(); };
      };
    },
  };

  // ── Demo scripts (one per game) ─────────────────────────────────────────
  const TGT = '#7fa58a';
  const DEMOS = {
    'quick-eq': (G) => {
      const boost = [{ type: 'peaking', freq: 1000, gain: 10, Q: 0.7 }];
      const cut = [{ type: 'peaking', freq: 1000, gain: -10, Q: 0.7 }];
      const P = 1250;
      return [
        { ms: 3200, cap: 'This is pink noise: the <b>DRY</b> signal. Every frequency, evenly balanced.', audio: Patch.dry,
          draw(g, W, H) { eqGrid(g, 16, 14, W - 32, H - 28); eqCurve(g, 16, 14, W - 32, H - 28, [], '#8f998b'); tag(g, 'DRY', 24, 30, '#8f998b'); } },
        { ms: 3600, cap: 'The <b>TARGET</b> is the same noise with an EQ applied. Here, a boost around 1 kHz.', audio: Patch.eq(boost),
          draw(g, W, H, p) { eqGrid(g, 16, 14, W - 32, H - 28); const k = ease(Math.min(1, p * 2.5)); eqCurve(g, 16, 14, W - 32, H - 28, [{ ...boost[0], gain: 10 * k }], TGT); tag(g, 'TARGET', 24, 30, TGT, true); } },
        { ms: 5000, cap: 'Flip between <b>TARGET</b> and <b>DRY</b> (Space or D) to hear exactly what the EQ changed.', audio: Patch.abToggle(boost, P),
          draw(g, W, H, p, ms) { const on = Math.floor(ms / P) % 2 === 0; eqGrid(g, 16, 14, W - 32, H - 28); eqCurve(g, 16, 14, W - 32, H - 28, on ? boost : [], on ? TGT : '#8f998b'); const w = tag(g, 'TARGET', 24, 30, TGT, on); tag(g, 'DRY', 30 + w, 30, '#8f998b', !on); } },
        { ms: 4400, cap: 'Two curves appear, <b>A</b> and <b>B</b>. Only one of them is on the TARGET.', audio: Patch.eq(boost),
          draw(g, W, H) { const w = (W - 44) / 2; [[boost, 'A', 16], [cut, 'B', 28 + w]].forEach(([b, n, x]) => { g.strokeStyle = 'rgba(236,230,211,0.12)'; roundRect(g, x, 12, w, H - 24, 8); g.stroke(); eqGrid(g, x + 6, 18, w - 12, H - 36); eqCurve(g, x + 6, 18, w - 12, H - 36, b, G.accent2); tag(g, n, x + 12, 34, G.accent2); }); } },
        { ms: 3800, cap: 'You heard a boost, so the answer is <b>A</b>. Click a curve or press <b>1</b> / <b>2</b>.', audio: Patch.eq(boost),
          draw(g, W, H, p) { const w = (W - 44) / 2; [[boost, 'A', 16, true], [cut, 'B', 28 + w, false]].forEach(([b, n, x, ok]) => { g.save(); g.globalAlpha = ok ? 1 : 0.4; g.strokeStyle = ok && p > 0.15 ? '#8fbf7f' : 'rgba(236,230,211,0.12)'; g.lineWidth = ok && p > 0.15 ? 2 : 1; roundRect(g, x, 12, w, H - 24, 8); g.stroke(); eqGrid(g, x + 6, 18, w - 12, H - 36); eqCurve(g, x + 6, 18, w - 12, H - 36, b, ok ? TGT : G.accent2); tag(g, n, x + 12, 34, G.accent2); g.restore(); if (p > 0.15) check(g, x + w - 22, 34, ok); }); } },
      ];
    },

    'freq-quiz': (G) => {
      const F = [125, 500, 2000, 8000], L = ['125', '500', '2k', '8k'];
      const DESC = ['<b>125 Hz</b>: the lows. Thump, boom and warmth.', '<b>500 Hz</b>: the body. Boxy and hollow when boosted.', '<b>2 kHz</b>: presence. Nasal, forward, honky.', '<b>8 kHz</b>: brilliance. Hiss, sizzle and air.'];
      const bump = f => [{ type: 'peaking', freq: f, gain: 12, Q: 1.4 }];
      const pads = (g, W, H, hi, state) => { // state: 'hi' | 'ok' | null
        const n = F.length, gap = 10, pw = (W - 32 - gap * (n - 1)) / n, y = H - 58;
        F.forEach((f, i) => {
          const x = 16 + i * (pw + gap), on = i === hi;
          const col = on ? (state === 'ok' ? '#8fbf7f' : G.accent2) : 'rgba(236,230,211,0.18)';
          g.fillStyle = on ? rgba(state === 'ok' ? '#8fbf7f' : G.accent, 0.22) : 'rgba(236,230,211,0.03)';
          g.strokeStyle = col; g.lineWidth = on ? 2 : 1; roundRect(g, x, y, pw, 44, 8); g.fill(); g.stroke();
          label(g, L[i], x + pw / 2, y + 22, on ? '#ece6d3' : 'rgba(236,230,211,0.6)', 15, 'center', '600');
          if (on && state === 'ok') check(g, x + pw - 14, y + 12, true);
        });
      };
      const curve = (g, W, H, bands, color) => { eqGrid(g, 16, 10, W - 32, H - 84); eqCurve(g, 16, 10, W - 32, H - 84, bands, color); };
      const learn = F.map((f, i) => ({ ms: 2300, cap: DESC[i], audio: Patch.eq(bump(f)),
        draw(g, W, H) { curve(g, W, H, bump(f), G.accent2); pads(g, W, H, i); } }));
      return [
        { ms: 3000, cap: 'Each round, <b>one band is boosted by 12 dB</b>. Today\'s bands: 125, 500, 2k and 8k. First, a tour:', audio: Patch.dry,
          draw(g, W, H) { curve(g, W, H, [], '#8f998b'); pads(g, W, H, -1); } },
        ...learn,
        { ms: 5000, cap: 'Now a mystery boost. Flip between <b>FILTERED</b> and <b>DRY</b> (Space or D) to hear what sticks out.', audio: Patch.abToggle(bump(2000), 1250),
          draw(g, W, H, p, ms) { const on = Math.floor(ms / 1250) % 2 === 0; curve(g, W, H, [], '#8f998b'); label(g, '?', W / 2, (H - 84) / 2 + 10, G.accent2, 34, 'center', '600'); const w = tag(g, 'FILTERED', 24, 26, G.accent2, on); tag(g, 'DRY', 30 + w, 26, '#8f998b', !on); pads(g, W, H, -1); } },
        { ms: 3600, cap: 'That\'s the presence region: <b>2 kHz</b>. Click the matching pad to answer.', audio: Patch.eq(bump(2000)),
          draw(g, W, H) { curve(g, W, H, bump(2000), '#8fbf7f'); pads(g, W, H, 2, 'ok'); } },
      ];
    },

    'spatial-specialist': (G) => {
      const TARGET = -0.6, GUESS = -0.5;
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
      const handle = (g, x, y, color) => { g.fillStyle = color; g.strokeStyle = '#0a0d0b'; g.lineWidth = 2; roundRect(g, x - 7, y - 16, 14, 32, 4); g.fill(); g.stroke(); };
      const sweep = t => Math.sin(t * 1.6);
      return [
        { ms: 4200, cap: 'Pink noise can sit anywhere between your <b>left</b> and <b>right</b> speakers. Headphones help.', audio: Patch.pan(sweep),
          draw(g, W, H, p, ms) { const X = field(g, W, H); source(g, X(sweep(ms / 1000)), H / 2 + 6, G.accent2); } },
        { ms: 4600, cap: 'Each round it\'s panned somewhere. Toggle <b>CENTER</b> (Space or D) to compare against the middle.', audio: Patch.pan(t => Math.floor(t / 1.15) % 2 === 0 ? TARGET : 0),
          draw(g, W, H, p, ms) { const X = field(g, W, H), c = Math.floor(ms / 1150) % 2 === 1; source(g, X(c ? 0 : TARGET), H / 2 + 6, c ? '#8f998b' : G.accent2); const w = tag(g, 'PANNED', 24, 24, G.accent2, !c); tag(g, 'CENTER', 30 + w, 24, '#8f998b', c); } },
        { ms: 3400, cap: '<b>Drag the handle</b> or click the field where you hear the sound.', audio: Patch.pan(() => TARGET),
          draw(g, W, H, p) { const X = field(g, W, H); const v = GUESS * ease(Math.min(1, p * 1.6)); handle(g, X(v), H / 2 + 6, G.accent2); label(g, 'Your answer', X(v), H / 2 - 24, G.accent2, 10, 'center'); } },
        { ms: 3800, cap: 'The target is revealed. <b>The closer you are, the more points</b> you score.', audio: Patch.pan(() => TARGET),
          draw(g, W, H, p) { const X = field(g, W, H); source(g, X(TARGET), H / 2 + 6, TGT); handle(g, X(GUESS), H / 2 + 6, G.accent2); label(g, 'Target L 60', X(TARGET), H / 2 - 30, TGT, 10, 'center'); if (p > 0.2) tag(g, '+92 pts', W - 92, 24, '#8fbf7f', true); } },
      ];
    },
  };

  // ── Demo player ─────────────────────────────────────────────────────────
  function DemoPlayer(G, canvas, captionEl, progressEl) {
    const steps = DEMOS[G.id] ? DEMOS[G.id](G) : [];
    let ac = null, noise = null, bus = null, out = null, cleanup = null;
    let idx = -1, stepStart = 0, raf = null, timer = null, playing = false, onEnd = null;

    progressEl.innerHTML = steps.map(() => '<span><i></i></span>').join('');
    const bars = [...progressEl.querySelectorAll('i')];

    function size() {
      const dpr = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
      return { dpr, W: r.width, H: r.height };
    }
    function render() {
      const { dpr, W, H } = size(), g = canvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const s = steps[Math.max(0, idx)];
      const ms = idx < 0 ? 0 : performance.now() - stepStart;
      const p = idx < 0 ? 0 : Math.min(1, ms / s.ms);
      if (s) s.draw(g, W, H, p, ms);
      bars.forEach((b, i) => { b.style.width = (i < idx ? 100 : i === idx ? p * 100 : 0) + '%'; });
      if (playing) raf = requestAnimationFrame(render);
    }
    function ensureAudio() {
      if (ac) return;
      ac = new (window.AudioContext || window.webkitAudioContext)();
      out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
      bus = ac.createGain(); bus.gain.value = 1;
      noise = ac.createBufferSource(); noise.buffer = makePink(ac, 4); noise.loop = true; noise.connect(bus); noise.start();
    }
    function go(i) {
      if (cleanup) { cleanup(); cleanup = null; }
      idx = i;
      if (idx >= steps.length) { stop(true); return; }
      const s = steps[idx];
      captionEl.innerHTML = s.cap;
      stepStart = performance.now();
      cleanup = s.audio({ ac, bus, out });
      timer = setTimeout(() => go(idx + 1), s.ms);
    }
    function play(cb) {
      onEnd = cb; ensureAudio();
      if (ac.state === 'suspended') ac.resume();
      out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0.55, ac.currentTime, 0.05);
      playing = true; clearTimeout(timer); cancelAnimationFrame(raf);
      go(0); render();
    }
    function stop(finished) {
      playing = false; clearTimeout(timer); cancelAnimationFrame(raf);
      if (cleanup) { cleanup(); cleanup = null; }
      if (ac) out.gain.setTargetAtTime(0, ac.currentTime, 0.03);
      if (finished) { idx = steps.length - 1; render(); bars.forEach(b => b.style.width = '100%'); }
      if (finished && onEnd) onEnd();
    }
    function destroy() {
      stop(false);
      if (ac) { const old = ac; try { noise.stop(); } catch (e) {} setTimeout(() => { try { old.close(); } catch (e) {} }, 120); ac = null; }
    }
    // Intro frame (first step's picture, no progress)
    captionEl.innerHTML = 'Watch a short demo with pink noise, or skip straight to the game.';
    requestAnimationFrame(render);
    window.addEventListener('resize', () => { if (!playing) render(); });
    return { play, stop, destroy, get playing() { return playing; } };
  }

  // ── In-game attach ──────────────────────────────────────────────────────
  function isDailyMode() { try { return new URLSearchParams(location.search).get('daily') === '1'; } catch (e) { return false; } }

  /**
   * cfg = {
   *   gameId,                  // must match PLAN id
   *   roundFn: 'newRound',     // global function that starts a round
   *   answerFns: ['submitAnswer'],
   *   skipFns:   ['skipRound'],  // count as a miss
   *   getScore(), getStreak(), getRounds(),
   *   lock(),                  // apply locked settings
   *   lockSelectors: [...], hideSelectors: [...],
   *   ready(),                 // optional promise awaited before start (e.g. loop list)
   *   beforeRound(),           // optional, runs before every round
   *   start(),                 // begin round 1 (called from a user click)
   *   stop(),                  // silence the game's audio
   * }
   */
  function attach(cfg) {
    if (!isDailyMode()) return null;
    const G = PLAN.find(g => g.id === cfg.gameId);
    if (!G) return null;
    injectCSS();
    const gIdx = PLAN.indexOf(G);
    const results = []; // [{correct, points}]
    let finished = false;

    // Lock settings
    try { cfg.lock && cfg.lock(); } catch (e) { console.warn('[Daily] lock failed', e); }
    (cfg.lockSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => { el.classList.add('dt-locked'); el.setAttribute('aria-disabled', 'true'); el.title = 'Locked during Daily Training'; }));
    (cfg.hideSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => el.classList.add('dt-hidden')));

    // HUD strip
    const hud = document.createElement('div');
    hud.className = 'dt-hud'; setAccentVars(hud, G);
    hud.innerHTML = `<span class="dt-hud-tag">Daily ${TRACK.name} · ${gIdx + 1}/${PLAN.length}</span>
      <span class="dt-hud-game">${esc(G.settings)}</span>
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
        const ret = orig.apply(this, arguments);
        // Only count if the call actually resolved a round (guards early returns)
        const resolved = cfg.isAnswered ? cfg.isAnswered() : true;
        if (resolved && r0 > results.length) {
          const points = Math.max(0, cfg.getScore() - s0);
          const correct = !isSkip && cfg.getStreak() > 0;
          results.push({ correct, points });
          paintDots();
        }
        return ret;
      };
    };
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
      const { state, justCompleted } = recordGame(G.id, { correct, total: results.length, score, rounds: results.map(r => r.correct) });
      showResult(G, { correct, score }, state, justCompleted);
    }

    // Kick off any loading (e.g. the loop list) while the intro is open
    const ready = Promise.resolve(cfg.ready ? cfg.ready() : null).catch(() => {});
    showIntro(G, gIdx, ready, () => { try { cfg.start(); } catch (e) { console.error(e); } });
    return { finish, results };
  }

  function showIntro(G, gIdx, ready, onStart) {
    const ov = document.createElement('div');
    ov.className = 'dt-overlay'; setAccentVars(ov, G);
    ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dtTitle">
      <div class="dt-eyebrow">Daily Training · ${TRACK.name} · ${gIdx + 1} of ${PLAN.length}</div>
      <h2 class="dt-title" id="dtTitle">${esc(G.name)}</h2>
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
    const player = DemoPlayer(G, ov.querySelector('canvas'), ov.querySelector('.dt-caption'), ov.querySelector('.dt-progress'));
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
    const next = nextGame(state);
    const t = totals(state);
    const ov = document.createElement('div');
    ov.className = 'dt-overlay'; setAccentVars(ov, G);
    const roundsHtml = (state.results[G.id].rounds || []).map(c => `<span class="dt-dot ${c ? 'c' : 'w'}"></span>`).join('');
    let body, actions;
    if (next) {
      body = `<p class="dt-sub">Next up: <b style="color:var(--text)">${esc(next.name)}</b> &middot; ${esc(next.skill)}</p>`;
      actions = `<a class="dt-btn primary" href="${gameUrl(next)}">Continue &rarr;</a><a class="dt-link" href="/daily/">Daily Training overview</a>`;
    } else {
      const streak = currentStreak(state);
      body = `<p class="dt-sub">${justCompleted ? 'All three games done. Nice work. Come back tomorrow to keep your streak going.' : 'All three games done for today.'}</p>
        <div class="dt-session">
          <div><b>${t.score}</b><small>Today's score</small></div>
          <div><b>${t.correct}/${t.total}</b><small>Correct</small></div>
          <div><b>${streak}</b><small>Day streak</small></div>
        </div>`;
      actions = `<a class="dt-btn primary" href="/daily/">See today's results &rarr;</a><a class="dt-link" href="${G.path}">Keep playing ${esc(G.name)}</a>`;
    }
    ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true">
      <div class="dt-eyebrow">${next ? `Game ${PLAN.indexOf(G) + 1} of ${PLAN.length} complete` : 'Daily Training complete'}</div>
      <h2 class="dt-title">${esc(G.name)}</h2>
      <div class="dt-result-score"><span class="dt-big">${r.score}</span><span class="dt-big-lbl">points &middot; ${r.correct}/${G.rounds} correct</span></div>
      <div class="dt-rounds">${roundsHtml}</div>
      ${body}
      <div class="dt-actions">${actions}</div>
    </div>`;
    document.body.appendChild(ov);
    const p = ov.querySelector('.dt-btn.primary'); if (p) p.focus();
  }

  window.DailyTraining = {
    TRACK, PLAN, load, currentStreak, isComplete, nextGame, totals, gameUrl, isDailyMode, attach, today,
  };
})();
