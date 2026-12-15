/* EQ Match — "How to play" demo (pink noise). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, eqGrid, eqCurve, eqNode, tag, label, ease, clamp01, lerp, lerpLog, TGT, GREY } = K;

  function steps(acc) {
    const T = { type: 'peaking', freq: 2000, gain: 10, Q: 1.4 };
    const U0 = { type: 'peaking', freq: 500, gain: 0, Q: 1.4 }, UF = { ...T, freq: 1800, gain: 9 };
    const DRAG = 4.8;
    const userAt = t => { const a = ease(clamp01(t / (DRAG * 0.4))), b = ease(clamp01((t - DRAG * 0.45) / (DRAG * 0.5))); return { ...U0, gain: lerp(0, UF.gain, a), freq: lerpLog(U0.freq, UF.freq, b) }; };
    const box = (W, H, top) => [14, top || 40, W - 28, H - (top || 40) - 10];
    const graph = (g, W, H, curves, opt) => {
      const o = opt || {}, [x, y, w, h] = box(W, H, o.top);
      UI.well(g, x, y, w, h); eqGrid(g, x + 4, y + 4, w - 8, h - 8, o.range);
      curves.forEach(c => { eqCurve(g, x + 4, y + 4, w - 8, h - 8, c.bands, c.color, c.alpha); if (c.node) c.bands.forEach(b => eqNode(g, x + 4, y + 4, w - 8, h - 8, b, c.color)); });
      if (o.hidden) label(g, '?', x + w * 0.72, y + h * 0.3, TGT, 26, 'center', '600');
    };
    const settings = (g, focus, s) => {
      let x = UI.group(g, 14, 18, 'BANDS', ['1', '2', '3'], (s.bands || 1) - 1, focus ? focus === 'bands' : undefined, acc);
      x = UI.group(g, x, 18, 'TIER', ['10–12', '8–10', '6–8', '4–6', '2–4', '0–2'], s.tier || 0, focus ? focus === 'tier' : undefined, acc);
      UI.group(g, x, 18, 'GAIN', ['Both', 'Boost', 'Cut'], s.dir == null ? 1 : s.dir, focus ? focus === 'dir' : undefined, acc);
    };
    const TIERS = [11, 9, 7, 5, 3, 1.2];
    const TYPES = [['Peaking', { type: 'peaking', freq: 1000, gain: 10, Q: 1.4 }], ['Low Shelf', { type: 'lowshelf', freq: 300, gain: 10 }], ['High Shelf', { type: 'highshelf', freq: 3000, gain: 10 }],
                   ['Low Pass', { type: 'lowpass', freq: 2500, gain: 0, Q: 0.9 }], ['High Pass', { type: 'highpass', freq: 400, gain: 0, Q: 0.9 }], ['Notch', { type: 'notch', freq: 1000, gain: 0, Q: 2 }]];
    return [
      { ms: 4600, cap: 'EQ Match hides an EQ on the <b>TARGET</b>. Your job: shape <b>your EQ</b> until it sounds the same.', audio: Patch.eq([T]),
        draw(g, W, H) { settings(g, null, {}); graph(g, W, H, [{ bands: [U0], color: acc.a2, node: true }], { hidden: true }); tag(g, 'TARGET HIDDEN', W - 130, 54, TGT); } },
      { ms: DRAG * 1000 + 400, cap: '<b>Drag a node</b>: left and right sets the frequency, up and down the gain. Scroll on a node to change its width (Q).', audio: Patch.eqLive(userAt),
        draw(g, W, H, p, ms) { const u = userAt(ms / 1000); settings(g, null, {}); graph(g, W, H, [{ bands: [u], color: acc.a2, node: true }]); tag(g, 'MY EQ', W - 80, 54, acc.a2, true); } },
      { ms: 5200, cap: 'Flip <b>TARGET</b> and <b>MY EQ</b> with Space, and press <b>D</b> for the dry sound. When they match, press <b>Check Answer</b> (Enter).', audio: Patch.abSwap([T], [UF], 1300),
        draw(g, W, H, p, ms) { const t = Math.floor(ms / 1300) % 2 === 0; settings(g, null, {}); graph(g, W, H, [{ bands: [UF], color: acc.a2, alpha: t ? 0.35 : 1, node: true }]); const w = tag(g, 'TARGET', W - 160, 54, TGT, t); tag(g, 'MY EQ', W - 154 + w, 54, acc.a2, !t); } },
      { ms: 4400, cap: '<b>Check Answer</b> reveals the target. Frequency counts most (70%) and gain the rest. Then press <b>New Round</b>.', audio: Patch.eq([T]),
        draw(g, W, H, p) { settings(g, null, {}); graph(g, W, H, [{ bands: [T], color: TGT }, { bands: [UF], color: acc.a2, node: true }]); if (p > 0.2) tag(g, 'Score 93', W - 96, 54, '#8fbf7f', true); } },
      { ms: 6600, cap: '<b>Bands</b> sets how many hidden bands to match (1–3). <b>Tier</b> sets their size, from Beginner (10–12 dB) down to Legend (0–2 dB).',
        audio: Patch.eqLive(t => ({ ...T, gain: TIERS[Math.min(5, Math.floor(t / 1.1))] })),
        draw(g, W, H, p, ms) { const i = Math.min(5, Math.floor(ms / 1100)); settings(g, ms < 2200 ? 'bands' : 'tier', { tier: i }); graph(g, W, H, [{ bands: [{ ...T, gain: TIERS[i] }], color: TGT }]); } },
      { ms: 5600, cap: '<b>Gain</b>: Boost, Cut or Both. Cuts are subtler, so listen for what’s missing.', audio: Patch.eqLive(t => ({ ...T, gain: Math.floor(t / 1.4) % 2 ? -10 : 10 })),
        draw(g, W, H, p, ms) { const cut = Math.floor(ms / 1400) % 2 === 1; settings(g, 'dir', { dir: cut ? 2 : 1 }); graph(g, W, H, [{ bands: [{ ...T, gain: cut ? -10 : 10 }], color: TGT }]); } },
      { ms: 7800, cap: 'Open <b>Filters &amp; Ranges</b> to choose the filter types (peaking, shelves, low/high pass, notch), limit the frequency range, and set the Q range.',
        audio: Patch.seq(TYPES.map(([, b]) => ({ ms: 1300, patch: Patch.eq([b]) }))),
        draw(g, W, H, p, ms) { const i = Math.min(5, Math.floor(ms / 1300)); UI.group(g, 14, 18, 'FILTERS', TYPES.map(t => t[0]), i, true, acc); graph(g, W, H, [{ bands: [TYPES[i][1]], color: TGT }], { range: ms > 4000 ? [100, 10000] : null }); if (ms > 4000) tag(g, 'HZ RANGE 100–10k', W - 150, 54, acc.a2, true); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.eq([T]) }),
      { ms: 4000, cap: 'Ready? Start with <b>1 band</b>, <b>Beginner</b> tier and <b>Boost</b>, then press <b>New Round</b>.', audio: Patch.eq([T]),
        draw(g, W, H) { settings(g, null, {}); graph(g, W, H, [{ bands: [T], color: TGT }, { bands: [UF], color: acc.a2, node: true }]); } },
    ];
  }

  K.define('eq-match', {
    title: 'EQ Match', sub: 'Shape your EQ until it matches the hidden one.',
    chips: ['1–3 bands', '6 gain tiers', '6 filter types'], height: 250,
    colors: ['#5ea97d', '#8cc8a2'], steps,
  });
})();
