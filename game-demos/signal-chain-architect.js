/* Signal Chain Architect — "How to play" demo (pink-noise hits). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, tag, label, roundRect, rgba, ease, check, lerp, TGT } = K;
  const MOD = {
    eq:         { name: 'EQ',         color: '#4fa3a5', spec: { fx: 'eq', p: { type: 'lowpass', freq: 1100, Q: 0.8 } } },
    compressor: { name: 'Compressor', color: '#f0a862', spec: { fx: 'comp', p: { threshold: -32, ratio: 8, knee: 6, attack: 3, release: 80 } } },
    reverb:     { name: 'Reverb',     color: '#a78bfa', spec: { fx: 'reverb', p: { size: 0.7, decay: 2.2, preDelay: 10, damping: 0.4, wet: 0.55 } } },
    saturation: { name: 'Saturation', color: '#e07b62', spec: { fx: 'dist', p: { drive: 0.6, mix: 0.85, type: 'soft', tone: 0 } } },
  };
  const NAMES = Object.keys(MOD);
  const PAT = { period: 0.55, accents: [1, 0.5, 0.75, 0.5], tau: 0.06, floor: 0.002 };
  const chainFx = order => order.map(k => MOD[k].spec);

  function steps(acc) {
    const box = (g, x, y, w, h, k, opt) => {
      const o = opt || {}, m = k && MOD[k];
      if (!m) { g.setLineDash([4, 4]); g.strokeStyle = o.hi ? acc.a2 : 'rgba(236,230,211,0.25)'; g.lineWidth = 1.5; roundRect(g, x, y, w, h, 8); g.stroke(); g.setLineDash([]); label(g, o.text || 'drop here', x + w / 2, y + h / 2, 'rgba(236,230,211,0.35)', 10, 'center'); return; }
      g.save(); g.globalAlpha = o.dim ? 0.35 : 1;
      g.fillStyle = rgba(m.color, 0.22); g.strokeStyle = m.color; g.lineWidth = o.hi ? 2.5 : 1.5; roundRect(g, x, y, w, h, 8); g.fill(); g.stroke();
      label(g, m.name, x + w / 2, y + h / 2, '#ece6d3', 12, 'center', '600');
      g.restore();
      if (o.ok != null) check(g, x + w - 12, y + 12, o.ok);
    };
    // IN → slots → OUT
    const chain = (g, W, y, slots, opt) => {
      const o = opt || {}, n = slots.length, sw = Math.min(130, (W - 120 - (n - 1) * 26) / n), h = 46, total = n * sw + (n - 1) * 26, x0 = (W - total) / 2;
      label(g, 'IN', x0 - 30, y + h / 2, 'rgba(236,230,211,0.5)', 11, 'center', '600'); label(g, 'OUT', x0 + total + 32, y + h / 2, 'rgba(236,230,211,0.5)', 11, 'center', '600');
      g.strokeStyle = 'rgba(236,230,211,0.3)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0 - 18, y + h / 2); g.lineTo(x0 + total + 18, y + h / 2); g.stroke();
      slots.forEach((k, i) => box(g, x0 + i * (sw + 26), y, sw, h, k, { hi: o.hi === i, ok: o.ok ? o.ok[i] : null, dim: o.dim }));
      return i => ({ x: x0 + i * (sw + 26), y, w: sw, h });
    };
    const palette = (g, W, y, hi, used) => { const w = (W - 28 - 30) / 4; NAMES.forEach((k, i) => box(g, 14 + i * (w + 10), y, w, 38, k, { hi: hi === k, dim: used && used.includes(k) })); };
    const settings = (g, focus, s) => {
      const x = UI.group(g, 14, 18, 'CHAIN', ['2', '3', '4'], (s.len || 2) - 2, focus ? focus === 'len' : undefined, acc);
      UI.group(g, x, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
    };
    const TARGET = ['saturation', 'reverb'];
    return [
      { ms: 5200, cap: 'Signal Chain Architect hides a <b>chain of effects</b> on the <b>TARGET</b>. Your job: work out which effects are in it, and in what order.', audio: Patch.fx(chainFx(TARGET), { pat: PAT }),
        draw(g, W, H) { settings(g, null, {}); chain(g, W, 70, [null, null], {}); palette(g, W, H - 56); label(g, 'MODULES', 14, H - 68, 'rgba(236,230,211,0.4)', 9, 'left', '600'); } },
      { ms: 8400, cap: 'Each module has its own sound. <b>EQ</b> darkens or thins, <b>Compressor</b> evens out the hits, <b>Reverb</b> adds a tail, <b>Saturation</b> adds grit.',
        audio: Patch.seq(NAMES.map(k => ({ ms: 2100, patch: Patch.fx([MOD[k].spec], { pat: PAT }) }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 2100)); settings(g, null, {}); chain(g, W, 70, [NAMES[i]], {}); palette(g, W, H - 56, NAMES[i]); } },
      { ms: 6000, cap: '<b>Order matters.</b> Saturation then Reverb distorts only the dry hit; Reverb then Saturation distorts the whole tail too.',
        audio: Patch.fxSwap(chainFx(['saturation', 'reverb']), chainFx(['reverb', 'saturation']), 1500, { pat: PAT }),
        draw(g, W, H, p, ms) { const a = Math.floor(ms / 1500) % 2 === 0; settings(g, null, {}); chain(g, W, 70, a ? ['saturation', 'reverb'] : ['reverb', 'saturation'], {}); tag(g, a ? 'SAT → REVERB' : 'REVERB → SAT', W / 2 - 50, 140, acc.a2, true); palette(g, W, H - 56, null); } },
      { ms: 6400, cap: '<b>Drag modules</b> into the slots (or click a module, then a slot). Flip <b>TARGET</b> and <b>YOUR CHAIN</b> with Space to compare.',
        audio: Patch.fxSwap(chainFx(TARGET), chainFx(['saturation', 'eq']), 1600, { pat: PAT }),
        draw(g, W, H, p, ms) { settings(g, null, {}); const placed = ms < 2200 ? [null, null] : ms < 4200 ? ['saturation', null] : ['saturation', 'eq']; const slot = chain(g, W, 70, placed, { hi: ms < 2200 ? 0 : ms < 4200 ? 1 : null }); palette(g, W, H - 56, null, placed.filter(Boolean));
          if (ms < 2200) { const k = ease(ms / 2200), w = (W - 58) / 4, s = slot(0); box(g, lerp(14 + 3 * (w + 10), s.x, k), lerp(H - 56, s.y, k), lerp(w, s.w, k), lerp(38, s.h, k), 'saturation', { hi: true }); }
          const t = Math.floor(ms / 1600) % 2 === 0, tw = tag(g, 'TARGET', W - 190, 140, TGT, t); tag(g, 'YOUR CHAIN', W - 184 + tw, 140, acc.a2, !t); } },
      { ms: 4800, cap: '<b>Submit Answer</b> checks each slot. Every module in the right position scores; get them all for a perfect round.', audio: Patch.fx(chainFx(TARGET), { pat: PAT }),
        draw(g, W, H, p) { settings(g, null, {}); chain(g, W, 60, ['saturation', 'eq'], { ok: p > 0.15 ? [true, false] : null }); if (p > 0.15) { label(g, 'TARGET', W / 2, 130, TGT, 10, 'center', '600'); chain(g, W, 140, TARGET, { dim: false }); } } },
      { ms: 7200, cap: 'Choose which <b>Effects</b> can appear, the <b>Chain</b> length (2 to 4 modules), and the <b>Difficulty</b>. Harder rounds make each effect subtler.',
        audio: Patch.fx(chainFx(['eq', 'compressor', 'saturation']), { pat: PAT }),
        draw(g, W, H, p, ms) { const len = Math.min(4, 2 + Math.floor(ms / 2400)); settings(g, ms < 4800 ? 'len' : 'diff', { len, diff: ms < 4800 ? 0 : Math.min(2, Math.floor((ms - 4800) / 800)) }); UI.group(g, 14, 48, 'EFFECTS', NAMES.map(k => MOD[k].name), [0, 1, 2, 3], false, acc); chain(g, W, 90, new Array(len).fill(null), {}); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-Shots', 'Loops', 'Upload Folder'], audio: Patch.fx(chainFx(TARGET), { pat: PAT }),
        cap: 'Pink noise makes each effect easy to isolate. Switch the source to <b>One-Shots</b> or <b>Loops</b> for real music, or <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.' }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> with a chain of <b>2</b>, then press <b>New Round</b>.', audio: Patch.fx(chainFx(TARGET), { pat: PAT }),
        draw(g, W, H) { settings(g, null, {}); chain(g, W, 70, TARGET, { ok: [true, true] }); palette(g, W, H - 56, null, TARGET); } },
    ];
  }

  K.define('signal-chain-architect', {
    title: 'Signal Chain Architect', sub: 'Work out the order of a hidden effects chain.',
    chips: ['EQ · Compressor · Reverb · Saturation', 'Chains of 2 to 4'], height: 260,
    colors: ['#8aa64a', '#adc672'], steps,
  });
})();
