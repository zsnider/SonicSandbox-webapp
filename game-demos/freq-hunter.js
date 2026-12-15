/* Freq Hunter — "How to play" demo (pink noise). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, tag, label, roundRect, rgba, ease, lerp, lerpLog, TGT, GREY } = K;
  const FMIN = 63, FMAX = 16000, LG = f => (Math.log10(f) - Math.log10(FMIN)) / (Math.log10(FMAX) - Math.log10(FMIN));

  function steps(acc) {
    const radar = (g, W, H, mode) => {
      const b = { x0: 44, y0: 40, w: W - 60, h: H - 64 };
      g.fillStyle = rgba(acc.a, 0.05); roundRect(g, b.x0, b.y0, b.w, b.h, 8); g.fill();
      g.strokeStyle = rgba(acc.a, 0.18); g.lineWidth = 1;
      [125, 500, 2000, 8000].forEach(f => { const y = b.y0 + b.h - LG(f) * b.h; g.beginPath(); g.moveTo(b.x0, y); g.lineTo(b.x0 + b.w, y); g.stroke(); label(g, f >= 1000 ? f / 1000 + 'k' : String(f), b.x0 - 6, y, 'rgba(236,230,211,0.35)', 9, 'right'); });
      [0.25, 0.5, 0.75].forEach(p => { g.strokeStyle = p === 0.5 ? rgba(acc.a, 0.35) : rgba(acc.a, 0.14); g.beginPath(); g.moveTo(b.x0 + b.w * p, b.y0); g.lineTo(b.x0 + b.w * p, b.y0 + b.h); g.stroke(); });
      ['L', 'C', 'R'].forEach((t, i) => label(g, t, b.x0 + b.w * i / 2, b.y0 + b.h + 13, 'rgba(236,230,211,0.45)', 11, 'center', '600'));
      if (mode === 'freq') { g.fillStyle = rgba(acc.a2, 0.12); g.fillRect(b.x0 + b.w / 2 - 14, b.y0, 28, b.h); }
      if (mode === 'pan') { const y = b.y0 + b.h - LG(1000) * b.h; g.fillStyle = rgba(acc.a2, 0.12); g.fillRect(b.x0, y - 14, b.w, 28); }
      return { X: p => b.x0 + (p + 1) / 2 * b.w, Y: f => b.y0 + b.h - LG(f) * b.h, b };
    };
    const blob = (g, x, y, c, ms, r0) => { const r = (r0 || 30) + 4 * Math.sin((ms || 0) / 160), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(c, 0.7)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); };
    const cross = (g, x, y, c) => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.moveTo(x - 15, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y + 15); g.stroke(); };
    const settings = (g, focus, s) => {
      const x = UI.group(g, 14, 18, 'MODE', ['Freq + Pan', 'Freq Only', 'Pan Only'], s.mode || 0, focus ? focus === 'mode' : undefined, acc);
      UI.group(g, x, 18, 'WIDTH', ['Wide Q1', 'Q2', 'Q4', 'Narrow Q8'], s.q == null ? 1 : s.q, focus ? focus === 'width' : undefined, acc);
    };
    const tri = t => 0.5 - 0.5 * Math.cos(t * 1.25);
    const T = { freq: 500, pan: 0.6, q: 2 }, GS = { freq: 620, pan: 0.48 };
    const QS = [1, 2, 4, 8];
    return [
      { ms: 4200, cap: 'Freq Hunter plays one <b>slice</b> of pink noise (a band-pass filter) somewhere in the stereo field. Find it on the radar.', audio: Patch.bandPan(() => ({ freq: 2000, pan: -0.5, q: 2 })),
        draw(g, W, H, p, ms) { settings(g, null, {}); const R = radar(g, W, H); blob(g, R.X(-0.5), R.Y(2000), acc.a2, ms); } },
      { ms: 5000, cap: '<b>Up and down is pitch</b>: boomy slices sit low on the radar, hissy ones up top.', audio: Patch.bandPan(t => ({ freq: lerpLog(125, 8000, tri(t)), pan: 0, q: 2 })),
        draw(g, W, H, p, ms) { settings(g, null, {}); const R = radar(g, W, H), f = lerpLog(125, 8000, tri(ms / 1000)); blob(g, R.X(0), R.Y(f), acc.a2, ms); label(g, f >= 1000 ? (f / 1000).toFixed(1) + ' kHz' : Math.round(f) + ' Hz', R.X(0) + 40, R.Y(f), acc.a2, 11, 'left', '600'); } },
      { ms: 4200, cap: '<b>Left and right is pan</b>: where it sits between your speakers. Headphones help.', audio: Patch.bandPan(t => ({ freq: 1000, pan: Math.sin(t * 1.6), q: 2 })),
        draw(g, W, H, p, ms) { settings(g, null, {}); const R = radar(g, W, H); blob(g, R.X(Math.sin(ms / 1000 * 1.6)), R.Y(1000), acc.a2, ms); } },
      { ms: 5000, cap: 'Press <b>Dry</b> (Space or D) to hear the full, centered sound for comparison.', audio: Patch.bandPan(t => ({ ...T, dry: Math.floor(t / 1.25) % 2 === 1 })),
        draw(g, W, H, p, ms) { settings(g, null, {}); const R = radar(g, W, H), dry = Math.floor(ms / 1250) % 2 === 1; if (dry) { g.fillStyle = 'rgba(143,153,139,0.16)'; roundRect(g, R.b.x0, R.b.y0, R.b.w, R.b.h, 8); g.fill(); } else blob(g, R.X(T.pan), R.Y(T.freq), acc.a2, ms); const w = tag(g, 'WET', R.b.x0 + 8, R.b.y0 + 16, acc.a2, !dry); tag(g, 'DRY', R.b.x0 + 14 + w, R.b.y0 + 16, GREY, dry); } },
      { ms: 4400, cap: '<b>Click the radar</b> where you hear it. The target appears, and the closer you are in pitch and pan, the more points.', audio: Patch.bandPan(() => T),
        draw(g, W, H, p, ms) { settings(g, null, {}); const R = radar(g, W, H), k = ease(Math.min(1, p * 2)); if (p < 0.55) { label(g, '?', R.X(0), R.Y(1000), acc.a2, 28, 'center', '600'); cross(g, lerp(R.X(-0.2), R.X(GS.pan), k), lerp(R.Y(4000), R.Y(GS.freq), k), acc.a2); } else { blob(g, R.X(T.pan), R.Y(T.freq), TGT, ms); cross(g, R.X(GS.pan), R.Y(GS.freq), acc.a2); tag(g, '+88 pts', R.b.x0 + R.b.w - 80, R.b.y0 + 16, '#8fbf7f', true); } } },
      { ms: 6600, cap: '<b>Mode</b>: Freq + Pan, <b>Freq Only</b> (just the height) or <b>Pan Only</b> (just left and right). Single-axis modes are a gentler start.',
        audio: Patch.seq([{ ms: 2200, patch: Patch.bandPan(() => T) }, { ms: 2200, patch: Patch.bandPan(() => ({ freq: 4000, pan: 0, q: 2 })) }, { ms: 2200, patch: Patch.bandPan(() => ({ freq: 1000, pan: -0.7, q: 2 })) }]),
        draw(g, W, H, p, ms) { const i = Math.min(2, Math.floor(ms / 2200)), mode = [null, 'freq', 'pan'][i]; settings(g, 'mode', { mode: i }); const R = radar(g, W, H, mode); const pos = [[T.pan, T.freq], [0, 4000], [-0.7, 1000]][i]; blob(g, R.X(pos[0]), R.Y(pos[1]), acc.a2, ms); } },
      { ms: 6600, cap: '<b>Width</b> sets how narrow the slice is. Wide (Q1) is a broad, easy-to-place band; Very Narrow (Q8) is a thin whistle and much harder.',
        audio: Patch.bandPan(t => ({ freq: 1500, pan: 0.3, q: QS[Math.min(3, Math.floor(t / 1.65))] })),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1650)); settings(g, 'width', { q: i }); const R = radar(g, W, H); blob(g, R.X(0.3), R.Y(1500), acc.a2, ms, [52, 36, 24, 14][i]); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.bandPan(() => T) }),
      { ms: 4000, cap: 'Ready? Try <b>Freq Only</b> or <b>Pan Only</b> with a <b>Wide</b> slice first, then press <b>Play</b>.', audio: Patch.bandPan(() => T),
        draw(g, W, H, p, ms) { settings(g, null, { mode: 1, q: 0 }); const R = radar(g, W, H, 'freq'); blob(g, R.X(0), R.Y(T.freq), acc.a2, ms, 50); } },
    ];
  }

  K.define('freq-hunter', {
    title: 'Freq Hunter', sub: 'Find a slice of sound by pitch and stereo position.',
    chips: ['Freq + Pan / Freq / Pan', 'Width Q1 to Q8'], height: 260,
    colors: ['#5bab94', '#8acbb5'], steps,
  });
})();
