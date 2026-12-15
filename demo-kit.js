/*
 * SonicSandbox — Demo kit
 * =======================
 * Shared engine for the pink-noise game demos: the modal styles, audio
 * "patches", canvas drawing helpers and the step-by-step DemoPlayer.
 *
 * Used by:
 *   daily.js              Daily Training intro demos (one per drill)
 *   /demos/<game>.js      full "How to play" demos opened from each game page
 *
 * A demo is an array of steps:
 *   { ms, cap (HTML caption), audio: Patch.xxx(...), draw(g, W, H, p, ms) }
 * where p = step progress 0..1 and ms = time into the step.
 *
 * DemoKit.open({...}) shows a demo in a modal (see the bottom of this file).
 */
(function () {
  'use strict';

  const TGT = '#7fa58a', GREY = '#8f998b';

  // ── Styles (injected once) ──────────────────────────────────────────────
  const CSS = `
  .dt-hud{width:100%;display:flex;align-items:center;gap:14px;padding:8px 24px;background:color-mix(in srgb,var(--dt-accent) 10%,var(--surface,#161d18));border-bottom:1px solid color-mix(in srgb,var(--dt-accent) 30%,transparent);font-family:'DM Sans',sans-serif;font-size:12px;color:var(--text,#ece6d3);box-sizing:border-box}
  .dt-hud-tag{font-family:'DM Mono',monospace;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--dt-accent2);white-space:nowrap}
  .dt-hud-game{color:var(--muted,#8f998b);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
  .dt-title small{font-family:'DM Sans',sans-serif;font-size:15px;color:var(--muted,#8f998b);margin-left:10px;letter-spacing:0}
  .dt-sub{font-size:13px;color:var(--muted,#8f998b);margin:0 0 16px}
  .dt-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
  .dt-chip{font-family:'DM Mono',monospace;font-size:11px;padding:4px 9px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-accent) 40%,transparent);color:var(--dt-accent2);background:color-mix(in srgb,var(--dt-accent) 10%,transparent)}
  .dt-stage{position:relative;background:var(--well,#0a0d0b);border:1px solid var(--border,rgba(236,230,211,.1));border-radius:12px;overflow:hidden}
  .dt-stage canvas{display:block;width:100%;height:210px}
  .dt-caption{min-height:44px;padding:12px 14px;font-size:14px;line-height:1.45;border-top:1px solid var(--border,rgba(236,230,211,.1));background:var(--surface2,#1e2720)}
  .dt-caption b{color:var(--dt-accent2);font-weight:600}
  .dt-progress{display:flex;gap:4px;padding:0 14px 12px;background:var(--surface2,#1e2720)}
  .dt-progress span{flex:1;height:3px;border-radius:2px;background:var(--border2,rgba(236,230,211,.22));overflow:hidden;position:relative}
  .dt-progress span{cursor:pointer}.dt-progress span:hover{background:rgba(236,230,211,.4)}
  .dt-modal-wide{max-width:640px}.dt-modal-wide .dt-caption{min-height:86px}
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
    const ov = document.querySelector('.dt-overlay');
    if (!ov) return;
    if (e.key === 'Escape' && ov._dkClose) ov._dkClose();
    e.stopImmediatePropagation();
  }, true);
  function setAccentVars(el, d) { el.style.setProperty('--dt-accent', d.accent); el.style.setProperty('--dt-accent2', d.accent2); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // ── Filter math for demo drawings (RBJ cookbook, fs = 48 kHz) ───────────
  const FS = 48000;
  function biquad(type, f0, gain, Q) {
    const A = Math.pow(10, gain / 40), w0 = 2 * Math.PI * f0 / FS, cw = Math.cos(w0), sw = Math.sin(w0);
    const alpha = sw / (2 * Q);
    if (type === 'peaking') return { b: [1 + alpha * A, -2 * cw, 1 - alpha * A], a: [1 + alpha / A, -2 * cw, 1 - alpha / A] };
    if (type === 'lowpass')  return { b: [(1 - cw) / 2, 1 - cw, (1 - cw) / 2], a: [1 + alpha, -2 * cw, 1 - alpha] };
    if (type === 'highpass') return { b: [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2], a: [1 + alpha, -2 * cw, 1 - alpha] };
    if (type === 'notch')    return { b: [1, -2 * cw, 1], a: [1 + alpha, -2 * cw, 1 - alpha] };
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
  // Web Audio shelves ignore Q (fixed slope S = 1, i.e. Q ≈ 0.707)
  const bandQ = b => (b.type === 'lowshelf' || b.type === 'highshelf') ? 0.7071 : (b.Q || 0.8);
  function responseDB(bands, f) { return bands.reduce((acc, b) => acc + magDB(biquad(b.type, b.freq, b.gain, bandQ(b)), f), 0); }

  // ── Drawing helpers ─────────────────────────────────────────────────────
  const LMIN = Math.log10(20), LMAX = Math.log10(20000);
  const fx = (f, x0, w) => x0 + (Math.log10(f) - LMIN) / (LMAX - LMIN) * w;
  function rgba(hex, a) { const h = hex.replace('#', ''); return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`; }
  function label(g, txt, x, y, color, size, align, font) {
    g.font = `${font || '500'} ${size || 11}px 'DM Mono', monospace`; g.fillStyle = color; g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillText(txt, x, y);
  }
  function eqGrid(g, x0, y0, w, h, range) {
    if (range) { // dim the parts of the spectrum outside the drill's range
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(x0, y0, fx(range[0], x0, w) - x0, h); g.fillRect(fx(range[1], x0, w), y0, x0 + w - fx(range[1], x0, w), h);
    }
    g.strokeStyle = 'rgba(236,230,211,0.06)'; g.lineWidth = 1;
    [100, 1000, 10000].forEach(f => { const x = fx(f, x0, w); g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + h); g.stroke(); });
    g.strokeStyle = 'rgba(236,230,211,0.12)'; g.beginPath(); g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); g.stroke();
    [[100, '100'], [1000, '1k'], [10000, '10k']].forEach(([f, t]) => label(g, t, fx(f, x0, w) + 4, y0 + h - 9, 'rgba(236,230,211,0.25)', 9));
  }
  const RANGE = 15;
  const dbY = (db, y0, h) => y0 + h / 2 - Math.max(-RANGE, Math.min(RANGE, db)) / RANGE * (h / 2 - 8);
  function eqCurve(g, x0, y0, w, h, bands, color, alpha) {
    const mid = y0 + h / 2;
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
    g.beginPath();
    for (let i = 0; i <= w; i += 2) {
      const f = Math.pow(10, LMIN + (i / w) * (LMAX - LMIN));
      const y = dbY(responseDB(bands, f), y0, h);
      i === 0 ? g.moveTo(x0 + i, y) : g.lineTo(x0 + i, y);
    }
    g.strokeStyle = color; g.lineWidth = 2.2; g.stroke();
    g.lineTo(x0 + w, mid); g.lineTo(x0, mid); g.closePath();
    g.fillStyle = rgba(color, 0.14); g.fill();
    g.restore();
  }
  function eqNode(g, x0, y0, w, h, b, color) {
    const x = fx(b.freq, x0, w), y = dbY(b.type === 'peaking' ? b.gain : b.gain / 2, y0, h);
    g.fillStyle = color; g.strokeStyle = '#0a0d0b'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.stroke();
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
  // A row of answer pads; state 'ok' marks the highlighted pad correct
  function pads(g, W, H, labels, hi, state, accent, accent2) {
    const n = labels.length, gap = 10, pw = (W - 32 - gap * (n - 1)) / n, y = H - 58;
    labels.forEach((t, i) => {
      const x = 16 + i * (pw + gap), on = i === hi, ok = on && state === 'ok';
      g.fillStyle = on ? rgba(ok ? '#8fbf7f' : accent, 0.22) : 'rgba(236,230,211,0.03)';
      g.strokeStyle = on ? (ok ? '#8fbf7f' : accent2) : 'rgba(236,230,211,0.18)'; g.lineWidth = on ? 2 : 1;
      roundRect(g, x, y, pw, 44, 8); g.fill(); g.stroke();
      label(g, t, x + pw / 2, y + 22, on ? '#ece6d3' : 'rgba(236,230,211,0.6)', 15, 'center', '600');
      if (ok) check(g, x + pw - 14, y + 12, true);
    });
  }
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpLog = (a, b, t) => Math.pow(10, lerp(Math.log10(a), Math.log10(b), t));

  // ── Demo audio (own AudioContext, pink noise) ───────────────────────────
  function makePink(ac, secs) {
    const len = Math.ceil(ac.sampleRate * secs), buf = ac.createBuffer(2, len, ac.sampleRate);
    const d = buf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    buf.getChannelData(1).set(d); // mono source in both channels so panning is clean
    return buf;
  }
  function filt(ac, b) { const n = ac.createBiquadFilter(); n.type = b.type; n.frequency.value = b.freq; n.gain.value = b.gain || 0; n.Q.value = b.Q || 0.8; return n; }
  function chain(A, bands, dest) {
    const nodes = bands.map(b => filt(A.ac, b));
    let head = A.bus; nodes.forEach(n => { head.connect(n); head = n; }); head.connect(dest);
    return nodes;
  }

  // Audio "patch" helpers. Each takes A = { ac, bus (noise out), out (master) }
  // and returns a cleanup function.
  const Patch = {
    dry(A) { A.bus.connect(A.out); return () => A.bus.disconnect(); },
    eq(bands) { return A => { const n = chain(A, bands, A.out); return () => { A.bus.disconnect(); n.forEach(x => x.disconnect()); }; }; },
    // Alternate between two EQ settings (bandsB may be [] for dry) every `period` ms, starting with A
    abSwap(bandsA, bandsB, period) {
      return A => {
        const ga = A.ac.createGain(), gb = A.ac.createGain();
        const na = chain(A, bandsA, ga), nb = chain(A, bandsB, gb);
        ga.connect(A.out); gb.connect(A.out);
        const t0 = A.ac.currentTime, p = period / 1000;
        for (let k = 0; k < 24; k++) { const on = k % 2 === 0, t = t0 + k * p; ga.gain.setTargetAtTime(on ? 1 : 0, t, 0.01); gb.gain.setTargetAtTime(on ? 0 : 1, t, 0.01); }
        return () => { A.bus.disconnect(); [...na, ...nb, ga, gb].forEach(x => x.disconnect()); };
      };
    },
    abToggle(bands, period) { return Patch.abSwap(bands, [], period); },
    // One filter whose settings follow fn(seconds) -> band
    eqLive(fn) {
      return A => {
        const f = filt(A.ac, fn(0)); A.bus.connect(f); f.connect(A.out);
        const start = performance.now();
        const tick = () => { const b = fn((performance.now() - start) / 1000), t = A.ac.currentTime; f.frequency.setTargetAtTime(b.freq, t, 0.03); f.gain.setTargetAtTime(b.gain, t, 0.03); };
        const iv = setInterval(tick, 30);
        return () => { clearInterval(iv); A.bus.disconnect(); f.disconnect(); };
      };
    },
    // Alternate A (reference) and B (A + db) every `period` ms, starting with A
    levelAB(db, period) {
      return A => {
        const g = A.ac.createGain(), base = 0.22, hi = base * Math.pow(10, db / 20);
        A.bus.connect(g); g.connect(A.out);
        const t0 = A.ac.currentTime, p = period / 1000;
        for (let k = 0; k < 24; k++) g.gain.setTargetAtTime(k % 2 === 0 ? base : hi, t0 + k * p, 0.008);
        return () => { A.bus.disconnect(); g.disconnect(); };
      };
    },
    pan(fn) { // fn(seconds) -> pan value
      return A => {
        const p = A.ac.createStereoPanner(); A.bus.connect(p); p.connect(A.out);
        const start = performance.now();
        const tick = () => p.pan.setTargetAtTime(Math.max(-1, Math.min(1, fn((performance.now() - start) / 1000))), A.ac.currentTime, 0.02);
        tick(); const iv = setInterval(tick, 30);
        return () => { clearInterval(iv); A.bus.disconnect(); p.disconnect(); };
      };
    },
    // Stereo width via mid/side: mid = the shared pink noise, side = an
    // independent pink noise added to L and subtracted from R. fn(seconds) -> 0..1
    width(fn) {
      return A => {
        const side = A.ac.createBufferSource(); side.buffer = makePink(A.ac, 4); side.loop = true;
        const mid = A.ac.createGain(), sl = A.ac.createGain(), sr = A.ac.createGain(), merge = A.ac.createChannelMerger(2);
        A.bus.connect(mid); mid.connect(A.out);
        side.connect(sl); side.connect(sr); sl.connect(merge, 0, 0); sr.connect(merge, 0, 1); merge.connect(A.out);
        side.start();
        const start = performance.now();
        const tick = () => {
          const w = clamp01(fn((performance.now() - start) / 1000)), n = 1 / Math.sqrt(1 + w * w), t = A.ac.currentTime;
          mid.gain.setTargetAtTime(n, t, 0.02); sl.gain.setTargetAtTime(w * n, t, 0.02); sr.gain.setTargetAtTime(-w * n, t, 0.02);
        };
        tick(); const iv = setInterval(tick, 30);
        return () => { clearInterval(iv); try { side.stop(); } catch (e) {} A.bus.disconnect(); [side, mid, sl, sr, merge].forEach(x => x.disconnect()); };
      };
    },
    // A band-pass slice placed in the stereo field. fn(seconds) -> { freq, pan, q, dry }
    bandPan(fn) {
      return A => {
        const bp = A.ac.createBiquadFilter(), pn = A.ac.createStereoPanner(), g = A.ac.createGain();
        bp.type = 'bandpass';
        A.bus.connect(bp); bp.connect(pn); pn.connect(g); g.connect(A.out);
        const start = performance.now();
        const tick = () => {
          const s = fn((performance.now() - start) / 1000), t = A.ac.currentTime;
          bp.frequency.setTargetAtTime(s.dry ? 1000 : s.freq, t, 0.02); bp.Q.setTargetAtTime(s.dry ? 0.1 : (s.q || 2), t, 0.02);
          pn.pan.setTargetAtTime(s.dry ? 0 : s.pan, t, 0.02); g.gain.setTargetAtTime(s.dry ? 0.9 : 2.6, t, 0.02); // a slice is much quieter than the full sound
        };
        tick(); const iv = setInterval(tick, 30);
        return () => { clearInterval(iv); A.bus.disconnect(); [bp, pn, g].forEach(x => x.disconnect()); };
      };
    },
    // Rhythmic pink-noise hits through a compressor whose settings follow fn(seconds) -> settings|null (null = dry)
    comp(fn) {
      return A => {
        const env = hitsNode(A), c = compNode(A.ac, fn(0) || DRY_COMP), mk = A.ac.createGain();
        env.connect(c); c.connect(mk); mk.connect(A.out);
        const start = performance.now();
        const tick = () => {
          const s = fn((performance.now() - start) / 1000) || DRY_COMP, t = A.ac.currentTime;
          c.threshold.setTargetAtTime(s.threshold, t, 0.03); c.ratio.setTargetAtTime(s.ratio, t, 0.03);
          mk.gain.setTargetAtTime(Math.pow(10, (s.makeup || 0) / 20), t, 0.03);
        };
        tick(); const iv = setInterval(tick, 30);
        return () => { clearInterval(iv); A.bus.disconnect(); [env, c, mk].forEach(x => x.disconnect()); };
      };
    },
    // Alternate two compressor settings every `period` ms, starting with sA
    compSwap(sA, sB, period) {
      return A => {
        const env = hitsNode(A), nodes = [env], outs = [sA, sB].map(s => {
          const c = compNode(A.ac, s), mk = A.ac.createGain(), g = A.ac.createGain();
          mk.gain.value = Math.pow(10, (s.makeup || 0) / 20);
          env.connect(c); c.connect(mk); mk.connect(g); g.connect(A.out); nodes.push(c, mk, g);
          return g;
        });
        const t0 = A.ac.currentTime, p = period / 1000;
        for (let k = 0; k < 24; k++) { const on = k % 2 === 0, t = t0 + k * p; outs[0].gain.setTargetAtTime(on ? 1 : 0, t, 0.01); outs[1].gain.setTargetAtTime(on ? 0 : 1, t, 0.01); }
        return () => { A.bus.disconnect(); nodes.forEach(x => x.disconnect()); };
      };
    },
    // Dry vs compressed hits, loudness-matched by measurement (like Quick Compress).
    // mode: 'dry' | 'comp' | 'ab' (alternate dry, comp, dry… every `period` ms)
    matched(s, mode, period) {
      return A => {
        const env = hitsNode(A), c = compNode(A.ac, s), mg = A.ac.createGain(), gd = A.ac.createGain(), gc = A.ac.createGain();
        const key = JSON.stringify(s);
        mg.gain.value = MATCH[key] || 0.5;
        env.connect(gd); gd.connect(A.out); env.connect(c); c.connect(mg); mg.connect(gc); gc.connect(A.out);
        const ad = A.ac.createAnalyser(), an = A.ac.createAnalyser(); ad.fftSize = an.fftSize = 2048;
        env.connect(ad); c.connect(an);
        const bd = new Float32Array(2048), bc = new Float32Array(2048);
        let md = MATCH_MS[key] ? MATCH_MS[key][0] : 0, mc = MATCH_MS[key] ? MATCH_MS[key][1] : 0;
        const iv = setInterval(() => {
          ad.getFloatTimeDomainData(bd); an.getFloatTimeDomainData(bc);
          let a = 0, b = 0; for (let i = 0; i < 2048; i++) { a += bd[i] * bd[i]; b += bc[i] * bc[i]; }
          md = md ? md * 0.96 + a * 0.04 : a; mc = mc ? mc * 0.96 + b * 0.04 : b;
          if (md > 1e-9 && mc > 1e-9) { const gain = Math.sqrt(md / mc); MATCH[key] = gain; MATCH_MS[key] = [md, mc]; mg.gain.setTargetAtTime(gain, A.ac.currentTime, 0.4); }
        }, 45);
        const t0 = A.ac.currentTime, p = (period || 1000) / 1000;
        if (mode === 'ab') { for (let k = 0; k < 24; k++) { const comp = k % 2 === 1, t = t0 + k * p; gd.gain.setTargetAtTime(comp ? 0 : 1, t, 0.01); gc.gain.setTargetAtTime(comp ? 1 : 0, t, 0.01); } }
        else { gd.gain.value = mode === 'dry' ? 1 : 0; gc.gain.value = mode === 'dry' ? 0 : 1; }
        return () => { clearInterval(iv); A.bus.disconnect(); [env, c, mg, gd, gc, ad, an].forEach(x => x.disconnect()); };
      };
    },
  };

  // Play several patches back to back inside one step: [{ ms, patch }]
  Patch.seq = function (items, loop) {
    return A => {
      let cleanup = null, i = 0, timer = null, alive = true;
      const next = () => {
        if (!alive) return; if (i >= items.length) { if (!loop) return; i = 0; }
        if (cleanup) cleanup(); cleanup = items[i].patch(A); timer = setTimeout(next, items[i].ms); i++;
      };
      next();
      return () => { alive = false; clearTimeout(timer); if (cleanup) cleanup(); };
    };
  };

  // ── Compression demo helpers ────────────────────────────────────────────
  // Pink-noise "hits": an 8th-note pattern with accents, fast decay to a quiet floor
  const HIT = { period: 0.25, accents: [1, 0.3, 0.65, 0.3], tau: 0.07, floor: 0.03 };
  function hitEnv(t) { const k = Math.floor(t / HIT.period), a = HIT.accents[((k % 4) + 4) % 4]; return Math.max(HIT.floor, a * Math.exp(-(t - k * HIT.period) / HIT.tau)); }
  function hitsNode(A, pat) {
    const P = pat || HIT, g = A.ac.createGain(), t0 = A.ac.currentTime + 0.02, n = P.accents.length; g.gain.value = P.floor;
    for (let k = 0; k < 160; k++) { const t = t0 + k * P.period; g.gain.setValueAtTime(P.accents[k % n], t); g.gain.setTargetAtTime(P.floor, t + 0.001, P.tau); }
    A.bus.connect(g); return g;
  }
  // Sparse hits for time-based effects (echoes and reverb tails ring out between them)
  const SPARSE = { period: 1.1, accents: [1, 0.55], tau: 0.035, floor: 0.0003 };

  // ── Effect builders: each returns { input, output, set(params), nodes } ──
  const FX = {
    delay(ac, p) {
      const input = ac.createGain(), output = ac.createGain(), dry = ac.createGain(), wet = ac.createGain(), d = ac.createDelay(2), fb = ac.createGain();
      input.connect(dry); dry.connect(output); input.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(output);
      const set = q => { const t = ac.currentTime; d.delayTime.setTargetAtTime(q.time / 1000, t, 0.05); fb.gain.setTargetAtTime(q.feedback / 100, t, 0.03); wet.gain.setTargetAtTime(q.wet / 100, t, 0.03); dry.gain.setTargetAtTime(1 - q.wet / 200, t, 0.03); };
      set(p); return { input, output, set, nodes: [input, output, dry, wet, d, fb] };
    },
    reverb(ac, p) {
      const input = ac.createGain(), output = ac.createGain(), dry = ac.createGain(), wet = ac.createGain(), pre = ac.createDelay(1), conv = ac.createConvolver(), damp = ac.createBiquadFilter();
      damp.type = 'lowpass'; input.connect(dry); dry.connect(output); input.connect(pre); pre.connect(conv); conv.connect(damp); damp.connect(wet); wet.connect(output);
      let key = '';
      const set = q => {
        const t = ac.currentTime, k = q.decay.toFixed(1) + '|' + q.size.toFixed(2);
        if (k !== key) { key = k; conv.buffer = makeIR(ac, q.decay, q.size); }
        pre.delayTime.setTargetAtTime((q.preDelay || 0) / 1000, t, 0.03);
        damp.frequency.setTargetAtTime(18000 - (q.damping == null ? 0.5 : q.damping) * 15000, t, 0.03);
        wet.gain.setTargetAtTime(q.wet, t, 0.03); dry.gain.setTargetAtTime(1 - q.wet * 0.6, t, 0.03);
      };
      set(p); return { input, output, set, nodes: [input, output, dry, wet, pre, conv, damp] };
    },
    dist(ac, p) {
      const input = ac.createGain(), output = ac.createGain(), dry = ac.createGain(), wet = ac.createGain(), pre = ac.createGain(), sh = ac.createWaveShaper(), tone = ac.createBiquadFilter(), post = ac.createGain();
      sh.oversample = '2x'; tone.type = 'highshelf'; tone.frequency.value = 3000;
      input.connect(dry); dry.connect(output); input.connect(pre); pre.connect(sh); sh.connect(tone); tone.connect(post); post.connect(wet); wet.connect(output);
      let key = '';
      const set = q => {
        const t = ac.currentTime, k = (q.type || 'soft') + q.drive.toFixed(2);
        if (k !== key) { key = k; sh.curve = distCurve(q.drive, q.type || 'soft'); }
        pre.gain.setTargetAtTime(1 + q.drive * 6, t, 0.03); post.gain.setTargetAtTime(1 / (1 + q.drive * 3), t, 0.03);
        tone.gain.setTargetAtTime(q.tone || 0, t, 0.03); wet.gain.setTargetAtTime(q.mix, t, 0.03); dry.gain.setTargetAtTime(1 - q.mix, t, 0.03);
      };
      set(p); return { input, output, set, nodes: [input, output, dry, wet, pre, sh, tone, post] };
    },
    eq(ac, p) { const f = ac.createBiquadFilter(); f.type = p.type || 'lowpass'; f.frequency.value = p.freq || 1500; f.Q.value = p.Q || 0.7; return { input: f, output: f, set: q => f.frequency.setTargetAtTime(q.freq, ac.currentTime, 0.05), nodes: [f] }; },
    comp(ac, p) { const c = compNode(ac, p), m = ac.createGain(); m.gain.value = Math.pow(10, (p.makeup == null ? autoMakeup(p) : p.makeup) / 20); c.connect(m); return { input: c, output: m, set: () => {}, nodes: [c, m] }; },
  };
  function makeIR(ac, decay, size) {
    const len = Math.max(1, Math.ceil(ac.sampleRate * Math.min(6, decay))), buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / ac.sampleRate, env = Math.exp(-6.9 * t / decay), early = t < 0.08 * (0.3 + size) && Math.random() < 0.002 ? 1.5 : 0;
        lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = (lp + early) * env * 0.5;
      }
    }
    return buf;
  }
  function distCurve(drive, type) {
    const n = 2048, c = new Float32Array(n), k = 1 + drive * 40;
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1) * 2 - 1;
      c[i] = type === 'hard' ? Math.max(-0.6, Math.min(0.6, x * k)) / 0.6
           : type === 'fold' ? Math.sin(x * k * 0.8)
           : type === 'tube' ? (x >= 0 ? Math.tanh(x * k) : Math.tanh(x * k * 0.6) * 0.9)
           : Math.tanh(x * k) / Math.tanh(k);
    }
    return c;
  }
  // Hits through a chain of effect builders. specs: [{ fx: 'delay', p: {...} }]; live(t) -> [params…] optional
  Patch.fx = function (specs, opt) {
    const o = opt || {};
    return A => {
      const env = hitsNode(A, o.pat || SPARSE), units = specs.map(sp => FX[sp.fx](A.ac, sp.p));
      let head = env; units.forEach(u => { head.connect(u.input); head = u.output; }); head.connect(A.out);
      const start = performance.now();
      const iv = o.live ? setInterval(() => { const ps = o.live((performance.now() - start) / 1000); ps.forEach((q, i) => q && units[i].set(q)); }, 40) : null;
      return () => { clearInterval(iv); A.bus.disconnect(); env.disconnect(); units.forEach(u => u.nodes.forEach(n => { try { n.disconnect(); } catch (e) {} })); };
    };
  };
  // Alternate two effect chains every `period` ms (e.g. TARGET vs YOURS), starting with A
  Patch.fxSwap = function (specsA, specsB, period, opt) {
    const o = opt || {};
    return A => {
      const env = hitsNode(A, o.pat || SPARSE), all = [];
      const outs = [specsA, specsB].map(specs => {
        const g = A.ac.createGain(), units = specs.map(sp => FX[sp.fx](A.ac, sp.p)); all.push(...units);
        let head = env; units.forEach(u => { head.connect(u.input); head = u.output; }); head.connect(g); g.connect(A.out); return g;
      });
      const t0 = A.ac.currentTime, p = period / 1000;
      for (let k = 0; k < 24; k++) { const on = k % 2 === 0, t = t0 + k * p; outs[0].gain.setTargetAtTime(on ? 1 : 0, t, 0.01); outs[1].gain.setTargetAtTime(on ? 0 : 1, t, 0.01); }
      return () => { A.bus.disconnect(); env.disconnect(); outs.forEach(x => x.disconnect()); all.forEach(u => u.nodes.forEach(n => { try { n.disconnect(); } catch (e) {} })); };
    };
  };
  const DRY_COMP = { threshold: 0, ratio: 1, knee: 0, makeup: 0 };
  const MATCH = {}, MATCH_MS = {};   // measured loudness-match gains, kept across demo steps
  function compNode(ac, s) {
    const c = ac.createDynamicsCompressor();
    c.threshold.value = s.threshold; c.ratio.value = s.ratio; c.knee.value = s.knee == null ? 6 : s.knee;
    c.attack.value = (s.attack == null ? 5 : s.attack) / 1000; c.release.value = (s.release == null ? 80 : s.release) / 1000;
    return c;
  }
  // Same rule of thumb the Compressor game uses for the target's makeup gain
  const autoMakeup = s => Math.min(24, Math.round(Math.max(0, -s.threshold) * (1 - 1 / s.ratio) * 0.4 * 2) / 2);
  // Static compressor curve with a soft knee (matches the Compressor game's transfer plot)
  function transferDb(inDb, s) {
    const thr = s.threshold, r = s.ratio, k = s.knee == null ? 6 : s.knee, d = inDb - thr;
    let out;
    if (2 * d < -k) out = inDb;
    else if (k > 0 && 2 * Math.abs(d) <= k) out = inDb + (1 / r - 1) * Math.pow(d + k / 2, 2) / (2 * k);
    else out = thr + d / r;
    return out + (s.makeup || 0);
  }
  // Input/output transfer graph (input -60..0 dB, output -60..+6 dB)
  function transferPlot(g, W, H, curves, opts) {
    const x0 = 46, y0 = 12, w = W - 62, h = H - 40;
    const X = db => x0 + (db + 60) / 60 * w, Y = db => y0 + h - (Math.max(-60, Math.min(6, db)) + 60) / 66 * h;
    g.strokeStyle = 'rgba(236,230,211,0.07)'; g.lineWidth = 1;
    [-48, -36, -24, -12, 0].forEach(d => { g.beginPath(); g.moveTo(X(d), y0); g.lineTo(X(d), y0 + h); g.stroke(); g.beginPath(); g.moveTo(x0, Y(d)); g.lineTo(x0 + w, Y(d)); g.stroke(); label(g, String(d), X(d), y0 + h + 10, 'rgba(236,230,211,0.28)', 9, 'center'); label(g, String(d), x0 - 6, Y(d), 'rgba(236,230,211,0.28)', 9, 'right'); });
    label(g, 'IN (dB)', x0 + w, y0 + h + 22, 'rgba(236,230,211,0.35)', 9, 'right'); label(g, 'OUT', x0 - 6, y0 + 2, 'rgba(236,230,211,0.35)', 9, 'right');
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(236,230,211,0.18)'; g.beginPath(); g.moveTo(X(-60), Y(-60)); g.lineTo(X(0), Y(0)); g.stroke(); g.setLineDash([]);
    curves.forEach(cv => {
      g.save(); g.globalAlpha = cv.alpha == null ? 1 : cv.alpha;
      g.beginPath(); for (let i = 0; i <= 120; i++) { const d = -60 + i / 2; const y = Y(transferDb(d, cv.s)); i ? g.lineTo(X(d), y) : g.moveTo(X(d), y); }
      g.strokeStyle = cv.color; g.lineWidth = 2.4; g.stroke();
      if (cv.thr) { const tx = X(cv.s.threshold), ty = Y(transferDb(cv.s.threshold, cv.s)); g.setLineDash([3, 4]); g.strokeStyle = rgba(cv.color, 0.6); g.lineWidth = 1; g.beginPath(); g.moveTo(tx, y0); g.lineTo(tx, y0 + h); g.stroke(); g.setLineDash([]); g.fillStyle = cv.color; g.beginPath(); g.arc(tx, ty, 5, 0, Math.PI * 2); g.fill(); label(g, `THR ${Math.round(cv.s.threshold)}`, tx + 6, y0 + 10, cv.color, 10, 'left', '600'); }
      g.restore();
    });
    return { x0, y0, w, h };
  }
  // A strip of hits as a mirrored waveform. s = compressor settings or null (dry).
  // Compressed strips are scaled to the same loudness as the dry one.
  const visGain = {};
  function hitsWave(g, x0, y0, w, h, s, color, playT) {
    const span = 2, inDb = e => 20 * Math.log10(e) - 6;
    const amp = e => s ? Math.pow(10, (transferDb(inDb(e), { ...s, makeup: 0 }) + 6) / 20) : e;
    const key = s ? JSON.stringify(s) : 'dry';
    if (!visGain[key]) { let a = 0, b = 0; for (let i = 0; i < 400; i++) { const e = hitEnv(i / 400 * span); a += e * e; b += amp(e) * amp(e); } visGain[key] = Math.sqrt(a / b); }
    const k = visGain[key], mid = y0 + h / 2;
    g.fillStyle = rgba(color, 0.75);
    for (let i = 0; i < w; i += 2) {
      const e = hitEnv(i / w * span), jitter = 0.75 + 0.25 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);
      const v = Math.min(1, amp(e) * k * jitter) * (h / 2 - 2);
      g.fillRect(x0 + i, mid - v, 1.6, v * 2);
    }
    if (playT != null) { const px = x0 + ((playT % span) / span) * w; g.fillStyle = 'rgba(236,230,211,0.7)'; g.fillRect(px, y0, 1.5, h); }
  }

  // ── Demo player ─────────────────────────────────────────────────────────
  function DemoPlayer(steps, canvas, captionEl, progressEl) {
    steps = steps || [];
    let ac = null, noise = null, bus = null, out = null, cleanup = null;
    let idx = -1, stepStart = 0, raf = null, timer = null, playing = false, onEnd = null;

    progressEl.innerHTML = steps.map(() => '<span><i></i></span>').join('');
    const bars = [...progressEl.querySelectorAll('i')];
    // While playing, click a segment to jump to that part
    [...progressEl.querySelectorAll('span')].forEach((sp, i) => sp.addEventListener('click', () => {
      if (playing) { clearTimeout(timer); go(i); }
    }));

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
    captionEl.innerHTML = 'Watch a short demo with pink noise, or skip straight to the game.';
    requestAnimationFrame(render);
    window.addEventListener('resize', () => { if (!playing) render(); });
    const total = steps.reduce((a, s) => a + s.ms, 0);
    return { play, stop, destroy, total, get playing() { return playing; } };
  }

  // ── Mini game UI for "How to play" demos ────────────────────────────────
  // All helpers take an accent pair { a, a2 } so each game keeps its colours.
  const UI = {
    // A labelled group of pills, e.g. GAIN [±12] [±9] … ; active = index or array; focus = highlight the group
    group(g, x, y, name, items, active, focus, acc) {
      g.save(); g.globalAlpha = focus === false ? 0.35 : 1;
      label(g, name, x, y, focus ? acc.a2 : 'rgba(236,230,211,0.45)', 9, 'left', '600');
      g.font = "600 10px 'DM Mono', monospace";
      let cx = x + g.measureText(name).width + 8;
      items.forEach((t, i) => {
        g.font = "600 10px 'DM Mono', monospace";
        const w = g.measureText(t).width + 14, on = Array.isArray(active) ? active.includes(i) : i === active;
        g.fillStyle = on ? rgba(acc.a, focus ? 0.45 : 0.25) : 'rgba(236,230,211,0.04)';
        g.strokeStyle = on ? (focus ? acc.a2 : rgba(acc.a2, 0.5)) : 'rgba(236,230,211,0.14)'; g.lineWidth = on && focus ? 1.5 : 1;
        roundRect(g, cx, y - 10, w, 20, 10); g.fill(); g.stroke();
        label(g, t, cx + w / 2, y, on ? '#ece6d3' : 'rgba(236,230,211,0.5)', 10, 'center', '600');
        cx += w + 4;
      });
      g.restore();
      return cx + 10;
    },
    // A row of larger buttons; hi = highlighted index; dashed: names drawn with a dashed border
    buttons(g, x, y, items, hi, name, acc, dashed) {
      if (name) { label(g, name, x, y, acc.a2, 9, 'left', '600'); g.font = "600 9px 'DM Mono', monospace"; x += g.measureText(name).width + 8; }
      items.forEach((t, i) => {
        g.font = "600 12px 'DM Sans', sans-serif";
        const w = g.measureText(t).width + 26, on = Array.isArray(hi) ? hi.includes(i) : i === hi;
        g.fillStyle = on ? rgba(acc.a, 0.35) : 'rgba(236,230,211,0.04)';
        g.strokeStyle = on ? acc.a2 : 'rgba(236,230,211,0.16)'; g.lineWidth = on ? 1.5 : 1;
        if (dashed && dashed.includes(t)) g.setLineDash([4, 3]);
        roundRect(g, x, y - 15, w, 30, 8); g.fill(); g.stroke(); g.setLineDash([]);
        g.fillStyle = on ? '#ece6d3' : 'rgba(236,230,211,0.6)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 2, y);
        x += w + 8;
      });
      return x;
    },
    // A dark display well
    well(g, x, y, w, h) { g.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(g, x, y, w, h, 8); g.fill(); },
    // A rotary knob. v = 0..1. locked = greyed out (not part of the puzzle)
    knob(g, cx, cy, r, v, name, valueText, color, locked, focus) {
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, a = a0 + (a1 - a0) * Math.max(0, Math.min(1, v));
      g.save(); g.globalAlpha = locked ? 0.35 : 1;
      if (focus) { g.fillStyle = rgba(color, 0.12); g.beginPath(); g.arc(cx, cy, r + 9, 0, Math.PI * 2); g.fill(); }
      g.lineCap = 'round'; g.lineWidth = 4;
      g.strokeStyle = 'rgba(236,230,211,0.12)'; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
      g.strokeStyle = locked ? 'rgba(236,230,211,0.35)' : color; g.beginPath(); g.arc(cx, cy, r, a0, a); g.stroke();
      g.fillStyle = '#151b17'; g.beginPath(); g.arc(cx, cy, r - 6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = locked ? 'rgba(236,230,211,0.4)' : '#ece6d3'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)); g.stroke();
      label(g, valueText, cx, cy + r + 13, locked ? 'rgba(236,230,211,0.5)' : '#ece6d3', 10, 'center', '600');
      label(g, name, cx, cy + r + 26, locked ? 'rgba(236,230,211,0.35)' : 'rgba(236,230,211,0.6)', 9, 'center');
      if (locked) label(g, 'LOCKED', cx, cy - r - 9, 'rgba(236,230,211,0.35)', 8, 'center', '600');
      g.restore();
    },
    // The standard "audio source" step shared by every audio game demo.
    // opt: { audio, names (pill labels), last: 'Upload Folder' }
    sourceStep(acc, opt) {
      const o = opt || {}, names = o.names || ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'];
      const blurb = ['Pink noise: every frequency, evenly balanced', 'One-shots: single drum and synth hits', 'Loops: short music loops, a new one each round'];
      return { ms: o.ms || 7200,
        cap: o.cap || 'Pink noise is the easiest to hear. For real music, switch the source to <b>One-shots</b> or <b>Loops</b>, or choose <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.',
        audio: o.audio || Patch.dry,
        draw(g, W, H, p, ms) {
          const i = Math.min(3, Math.floor(ms / 1800));
          UI.buttons(g, 14, 26, names, i, 'SOURCE', acc, [names[3]]);
          const x = 14, y = 52, w = W - 28, h = H - 66; UI.well(g, x, y, w, h);
          if (i === 3) {
            g.fillStyle = rgba(acc.a, 0.35); g.strokeStyle = acc.a2; g.lineWidth = 1.5;
            roundRect(g, x + w / 2 - 110, y + h / 2 - 41, 46, 10, 3); g.fill(); roundRect(g, x + w / 2 - 110, y + h / 2 - 35, 120, 70, 6); g.fill(); g.stroke();
            ['kick-loop.wav', 'my-mix-v3.mp3', 'vocal-take.wav'].forEach((n, k) => label(g, '♪ ' + n, x + w / 2 + 26, y + h / 2 - 20 + k * 20, 'rgba(236,230,211,0.75)', 11));
          } else label(g, blurb[i], x + w / 2, y + h / 2, 'rgba(236,230,211,0.75)', 12, 'center');
        } };
    },
    // The "Filters & Ranges"/"Parameter Ranges" style step for games with range panels
    rangeRow(g, x, y, w, name, lo, hi, min, max, text, acc, focus) {
      label(g, name, x, y, focus ? acc.a2 : 'rgba(236,230,211,0.55)', 10, 'left', '600');
      const tx = x + 110, tw = w - 200;
      g.fillStyle = 'rgba(236,230,211,0.1)'; roundRect(g, tx, y - 3, tw, 6, 3); g.fill();
      const a = tx + (lo - min) / (max - min) * tw, b = tx + (hi - min) / (max - min) * tw;
      g.fillStyle = focus ? acc.a2 : rgba(acc.a2, 0.6); roundRect(g, a, y - 3, Math.max(4, b - a), 6, 3); g.fill();
      [a, b].forEach(px => { g.fillStyle = '#ece6d3'; g.beginPath(); g.arc(px, y, 5, 0, Math.PI * 2); g.fill(); });
      label(g, text, tx + tw + 12, y, 'rgba(236,230,211,0.75)', 10, 'left');
    },
  };

  // ── Music theory helpers (synth notes, grand staff, keyboard) ───────────
  const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);
  // Schedule notes on a soft piano-like synth. events: [{ t, m: midi | [midi…], d (seconds) }]
  Patch.notes = function (events) {
    return A => {
      const bus = A.ac.createGain(), lp = A.ac.createBiquadFilter(); bus.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 3500;
      bus.connect(lp); lp.connect(A.out);
      const t0 = A.ac.currentTime + 0.05, nodes = [];
      events.forEach(ev => (Array.isArray(ev.m) ? ev.m : [ev.m]).forEach(m => {
        const st = t0 + ev.t, d = ev.d || 0.8, f = midiHz(m), env = A.ac.createGain();
        env.gain.setValueAtTime(0, st); env.gain.linearRampToValueAtTime(0.5, st + 0.008);
        env.gain.setTargetAtTime(0.22, st + 0.01, 0.25); env.gain.setTargetAtTime(0, st + d, 0.12);
        [['triangle', 1, 1], ['sine', 2, 0.35], ['sine', 3, 0.12]].forEach(([type, mul, lvl]) => {
          const o = A.ac.createOscillator(), og = A.ac.createGain(); o.type = type; o.frequency.value = f * mul; og.gain.value = lvl;
          o.connect(og); og.connect(env); o.start(st); o.stop(st + d + 0.8); nodes.push(o, og);
        });
        env.connect(bus); nodes.push(env);
      }));
      return () => { nodes.forEach(n => { try { n.stop && n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }); bus.disconnect(); lp.disconnect(); };
    };
  };
  // Note spelling: midi -> { letter 0..6 (C..B), acc '' | '♯' | '♭', oct }
  const SHARP = [[0, ''], [0, '♯'], [1, ''], [1, '♯'], [2, ''], [3, ''], [3, '♯'], [4, ''], [4, '♯'], [5, ''], [5, '♯'], [6, '']];
  const FLAT  = [[0, ''], [1, '♭'], [1, ''], [2, '♭'], [2, ''], [3, ''], [4, '♭'], [4, ''], [5, '♭'], [5, ''], [6, '♭'], [6, '']];
  const LETTERS = 'CDEFGAB';
  function spell(m, flats) { const [l, a] = (flats ? FLAT : SHARP)[((m % 12) + 12) % 12]; return { letter: l, acc: a, oct: Math.floor(m / 12) - 1, name: LETTERS[l] + a }; }
  // Grand staff. notes: [{ m, x, color, flats }] (x relative 0..1 across the staff). Returns geometry.
  function grandStaff(g, x0, y0, w, h, notes, opt) {
    const o = opt || {}, gap = Math.min(12, h / 17), top = y0 + (h - 12 * gap) / 2, treB = top + gap * 4, basT = treB + gap * 4, basB = basT + gap * 4;
    g.strokeStyle = 'rgba(236,230,211,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { [treB - i * gap, basB - i * gap].forEach(y => { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + w, y); g.stroke(); }); }
    g.beginPath(); g.moveTo(x0, treB - 4 * gap); g.lineTo(x0, basB); g.stroke();
    g.fillStyle = 'rgba(236,230,211,0.75)'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `${gap * 7}px serif`; g.fillText('𝄞', x0 + gap * 2, treB + gap * 1.2);
    g.font = `${gap * 3.4}px serif`; g.fillText('𝄢', x0 + gap * 2, basB - gap * 0.9);
    // y for a diatonic step number (C4 = 28)
    const yOf = d => d >= 28 ? treB - (d - 30) * gap / 2 : basB - (d - 18) * gap / 2;
    (notes || []).forEach(n => {
      const s = spell(n.m, n.flats), d = (s.oct * 7) + s.letter, x = x0 + gap * 5 + n.x * (w - gap * 7), y = yOf(d), c = n.color || '#ece6d3';
      // ledger lines
      g.strokeStyle = 'rgba(236,230,211,0.5)'; g.lineWidth = 1;
      const treble = d >= 28, bottom = treble ? 30 : 18, top = bottom + 8;
      for (let L = (treble ? 28 : 16); L >= d && L < bottom; L -= 2) { const yy = yOf(L); g.beginPath(); g.moveTo(x - gap * 1.1, yy); g.lineTo(x + gap * 1.1, yy); g.stroke(); }
      for (let L = top + 2; L <= d; L += 2) { const yy = yOf(L); g.beginPath(); g.moveTo(x - gap * 1.1, yy); g.lineTo(x + gap * 1.1, yy); g.stroke(); }
      g.fillStyle = c; g.beginPath(); g.ellipse(x, y, gap * 0.62, gap * 0.45, -0.35, 0, Math.PI * 2); g.fill();
      if (s.acc && !n.noAcc) { g.font = `${gap * 1.9}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.acc, x - gap * 1.5, y); }
      if (n.label) label(g, n.label, x, basB + gap * 2.2, c, 10, 'center', '600');
    });
    return { treB, basB, gap };
  }
  // Piano keyboard from lo..hi midi. hl: { midi: color }
  function keyboard(g, x0, y0, w, h, lo, hi, hl) {
    const white = []; for (let m = lo; m <= hi; m++) if (!SHARP[m % 12][1]) white.push(m);
    const kw = w / white.length, map = hl || {};
    white.forEach((m, i) => { g.fillStyle = map[m] || '#e9e4d4'; g.strokeStyle = '#101511'; g.lineWidth = 1; roundRect(g, x0 + i * kw, y0, kw - 1, h, 3); g.fill(); g.stroke(); });
    white.forEach((m, i) => { const b = m + 1; if (b <= hi && SHARP[b % 12][1]) { g.fillStyle = map[b] || '#1c211d'; roundRect(g, x0 + (i + 1) * kw - kw * 0.32, y0, kw * 0.64, h * 0.6, 2); g.fill(); } });
  }

  // The game page's own accent colours (hex), falling back to the given pair
  function pageAccent(fa, fa2) {
    const cs = getComputedStyle(document.body), hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v : null;
    return { a: hex(cs.getPropertyValue('--accent').trim()) || fa, a2: hex(cs.getPropertyValue('--accent2').trim()) || fa2 };
  }

  // Register a game's demo: DemoKit.define('quick-eq', { title, sub, chips, height, colors: [a, a2], steps(acc) })
  // Opened with DemoKit.open(SSDemos[id]). Colours follow the page's --accent when it's a hex value.
  function define(id, d) {
    window.SSDemos = window.SSDemos || {};
    window.SSDemos[id] = {
      title: d.title, sub: d.sub, chips: d.chips, height: d.height, hint: d.hint,
      get accent() { return pageAccent(...d.colors).a; }, get accent2() { return pageAccent(...d.colors).a2; },
      steps: () => d.steps(pageAccent(...d.colors)),
    };
  }

  // ── Standalone demo modal (e.g. "Watch the demo" in a game's How to play) ──
  // cfg = { title, eyebrow, sub, accent, accent2, chips: [..], steps: [..] | () => [..],
  //         hint, height (canvas px) }
  function openDemo(cfg) {
    injectCSS();
    const ov = document.createElement('div');
    ov.className = 'dt-overlay'; setAccentVars(ov, cfg);
    const chips = (cfg.chips || []).map(c => `<span class="dt-chip">${esc(c)}</span>`).join('');
    ov.innerHTML = `<div class="dt-modal dt-modal-wide" role="dialog" aria-modal="true" aria-labelledby="dkTitle">
      <div class="dt-eyebrow">${esc(cfg.eyebrow || 'How to play')}</div>
      <h2 class="dt-title" id="dkTitle">${esc(cfg.title)}</h2>
      ${cfg.sub ? `<p class="dt-sub">${esc(cfg.sub)}</p>` : ''}
      ${chips ? `<div class="dt-chips">${chips}</div>` : ''}
      <div class="dt-stage"><canvas style="height:${cfg.height || 240}px"></canvas><div class="dt-caption"></div><div class="dt-progress"></div></div>
      <div class="dt-actions">
        <button class="dt-btn primary" data-act="play"></button>
        <button class="dt-btn" data-act="close">Close</button>
      </div>
      <div class="dt-hint">${cfg.hint || 'Demo uses pink noise. Click a segment of the progress bar to jump to that part.'}</div>
    </div>`;
    document.body.appendChild(ov);
    const steps = typeof cfg.steps === 'function' ? cfg.steps() : cfg.steps;
    const playBtn = ov.querySelector('[data-act="play"]'), closeBtn = ov.querySelector('[data-act="close"]');
    const player = DemoPlayer(steps, ov.querySelector('canvas'), ov.querySelector('.dt-caption'), ov.querySelector('.dt-progress'));
    const idle = () => { playBtn.innerHTML = `&#9654; Play demo <span style="opacity:.65;font-weight:400">${Math.round(player.total / 1000)}s</span>`; };
    idle();
    const ended = () => { playBtn.classList.remove('primary'); playBtn.innerHTML = '&#8635; Replay'; closeBtn.classList.add('primary'); closeBtn.textContent = 'Got it'; closeBtn.focus(); };
    playBtn.addEventListener('click', () => {
      if (player.playing) { player.stop(false); idle(); return; }
      playBtn.innerHTML = '&#9632; Stop demo'; player.play(ended);
    });
    const close = () => { player.destroy(); ov.remove(); if (cfg.onClose) cfg.onClose(); };
    ov._dkClose = close;
    closeBtn.addEventListener('click', close);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    playBtn.focus();
    return { close };
  }

  window.DemoKit = {
    injectCSS, setAccentVars, esc, biquad, magDB, responseDB, fx, rgba, label, eqGrid, dbY, eqCurve, eqNode, tag, roundRect, check, pads, ease, clamp01, lerp, lerpLog, makePink, filt, chain, Patch, HIT, hitEnv, hitsNode, DRY_COMP, compNode, autoMakeup, transferDb, transferPlot, hitsWave, DemoPlayer, TGT, GREY, UI, midiHz, spell, grandStaff, keyboard, FX, SPARSE, pageAccent, define, open: openDemo,
  };
})();
