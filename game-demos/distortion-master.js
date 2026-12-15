/* Distortion Master — "How to play" demo (pink-noise hits). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, tag, label, roundRect, rgba, lerp, TGT, HIT } = K;
  const TYPES = [['soft', 'Soft Clip'], ['hard', 'Hard Clip'], ['tube', 'Tape'], ['fold', 'Foldback']];
  const PARAMS = [['drive', 'Drive'], ['mix', 'Wet/Dry'], ['type', 'Type'], ['tone', 'Tone']];
  const LADDER = [['drive'], ['drive', 'mix'], ['drive', 'mix', 'type'], ['drive', 'mix', 'type', 'tone']];

  function steps(acc) {
    const T = { drive: 0.55, mix: 0.7, type: 'soft', tone: 0 }, U = { ...T, drive: 0.15 }, UF = { ...T, drive: 0.5 };
    const DENSE = { period: 0.25, accents: [1, 0.4, 0.7, 0.4], tau: 0.12, floor: 0.08 };
    const fx = q => [{ fx: 'dist', p: q }];
    const opt = { pat: DENSE };
    const live = fn => Patch.fx(fx(fn(0)), { pat: DENSE, live: t => [fn(t)] });
    const diff = (g, i, focus) => UI.group(g, 14, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard', 'Pro', 'Custom'], i, focus, acc);
    const shape = (x, q) => { const k = 1 + q.drive * 9; return q.type === 'hard' ? Math.max(-0.6, Math.min(0.6, x * k)) / 0.6 : q.type === 'fold' ? Math.sin(x * k * 0.8) : q.type === 'tube' ? (x >= 0 ? Math.tanh(x * k) : Math.tanh(x * k * 0.6) * 0.9) : Math.tanh(x * k) / Math.tanh(k); };
    // Left: the waveshaper curve. Right: a sine wave before (grey) and after (colour) distortion.
    const view = (g, W, H, q, color, alpha) => {
      const top = 46, h = H - top - 82, s = Math.min(h, 150), x0 = 30;
      g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
      g.strokeStyle = 'rgba(236,230,211,0.12)'; g.lineWidth = 1; g.strokeRect(x0, top, s, s);
      g.beginPath(); g.moveTo(x0, top + s / 2); g.lineTo(x0 + s, top + s / 2); g.moveTo(x0 + s / 2, top); g.lineTo(x0 + s / 2, top + s); g.stroke();
      g.strokeStyle = color; g.lineWidth = 2.2; g.beginPath();
      for (let i = 0; i <= 80; i++) { const x = i / 40 - 1, y = q.mix * shape(x * 0.6, q) + (1 - q.mix) * x * 0.6; i ? g.lineTo(x0 + (x + 1) / 2 * s, top + s / 2 - y * s / 2) : g.moveTo(x0 + (x + 1) / 2 * s, top + s / 2 - y * s / 2); }
      g.stroke(); label(g, 'CURVE', x0, top - 8, 'rgba(236,230,211,0.4)', 9, 'left', '600');
      const wx = x0 + s + 30, ww = W - wx - 20, mid = top + s / 2;
      g.strokeStyle = 'rgba(236,230,211,0.25)'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i <= ww; i += 2) { const v = Math.sin(i / ww * Math.PI * 6) * 0.6; i ? g.lineTo(wx + i, mid - v * s / 2) : g.moveTo(wx + i, mid - v * s / 2); } g.stroke();
      g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= ww; i += 2) { const x = Math.sin(i / ww * Math.PI * 6) * 0.6, v = q.mix * shape(x, q) + (1 - q.mix) * x; i ? g.lineTo(wx + i, mid - v * s / 2 * 0.9) : g.moveTo(wx + i, mid - v * s / 2 * 0.9); } g.stroke();
      label(g, 'WAVEFORM', wx, top - 8, 'rgba(236,230,211,0.4)', 9, 'left', '600');
      g.restore();
    };
    const knobs = (g, W, H, q, active, focus) => {
      const norm = { drive: q.drive, mix: q.mix, type: TYPES.findIndex(t => t[0] === q.type) / 3, tone: (q.tone + 12) / 24 };
      const txt = { drive: Math.round(q.drive * 100) + '%', mix: Math.round(q.mix * 100) + '%', type: TYPES.find(t => t[0] === q.type)[1], tone: (q.tone > 0 ? '+' : '') + q.tone.toFixed(0) + ' dB' };
      const w = (W - 28) / 4; PARAMS.forEach(([k, n], i) => UI.knob(g, 14 + w * (i + 0.5), H - 52, 17, norm[k], n, txt[k], acc.a2, !active.includes(k), focus === k));
    };
    const tri = t => 0.5 - 0.5 * Math.cos(t * 1.1);
    return [
      { ms: 5000, cap: 'Distortion Master hides a distortion on the <b>TARGET</b>. Turn your knobs until yours sounds the same. On <b>Easy</b> only <b>Drive</b> is unlocked.', audio: Patch.fx(fx(T), opt),
        draw(g, W, H) { diff(g, 0); view(g, W, H, U, acc.a2); knobs(g, W, H, U, LADDER[0]); tag(g, 'TARGET HIDDEN', W - 130, 18, TGT); } },
      { ms: 5800, cap: '<b>Drive</b> pushes the sound into the curve. More drive flattens the peaks and adds grit and harmonics.', audio: live(t => ({ ...T, drive: lerp(0.02, 0.95, tri(t)) })),
        draw(g, W, H, p, ms) { const q = { ...T, drive: lerp(0.02, 0.95, tri(ms / 1000)) }; diff(g, 0); view(g, W, H, q, acc.a2); knobs(g, W, H, q, LADDER[0], 'drive'); } },
      { ms: 7200, cap: '<b>Type</b> changes the character: Soft Clip is smooth, Hard Clip is harsh, Tape is warm and uneven, Foldback is wild.',
        audio: Patch.seq(TYPES.map(([k]) => ({ ms: 1800, patch: Patch.fx(fx({ ...T, type: k, drive: 0.6 }), opt) }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1800)), q = { ...T, type: TYPES[i][0], drive: 0.6 }; diff(g, 2); view(g, W, H, q, acc.a2); knobs(g, W, H, q, LADDER[2], 'type'); } },
      { ms: 5800, cap: '<b>Tone</b> tilts the distortion darker or brighter, and <b>Wet/Dry</b> blends it with the clean sound.', audio: live(t => ({ ...T, tone: lerp(-12, 12, tri(t)), mix: lerp(0.3, 1, tri(t)) })),
        draw(g, W, H, p, ms) { const k = tri(ms / 1000), q = { ...T, tone: lerp(-12, 12, k), mix: lerp(0.3, 1, k) }; diff(g, 3); view(g, W, H, q, acc.a2); knobs(g, W, H, q, LADDER[3], ms < 2900 ? 'tone' : 'mix'); } },
      { ms: 5600, cap: 'Flip <b>TARGET</b> and <b>YOURS</b> with Space, and press <b>D</b> for the dry sound. When they match, press <b>Check Match</b> (Enter).', audio: Patch.fxSwap(fx(T), fx(U), 1400, opt),
        draw(g, W, H, p, ms) { const t = Math.floor(ms / 1400) % 2 === 0; diff(g, 0); view(g, W, H, U, acc.a2, t ? 0.3 : 1); knobs(g, W, H, U, LADDER[0]); const w = tag(g, 'TARGET', W - 160, 18, TGT, t); tag(g, 'YOURS', W - 154 + w, 18, acc.a2, !t); } },
      { ms: 4400, cap: '<b>Check Match</b> reveals the target settings next to yours. Then press <b>New Round</b>.', audio: Patch.fx(fx(UF), opt),
        draw(g, W, H, p) { diff(g, 0); view(g, W, H, T, TGT, 0.6); view(g, W, H, UF, acc.a2, 0.9); knobs(g, W, H, UF, LADDER[0]); if (p > 0.2) tag(g, 'Score 94', W - 90, 18, '#8fbf7f', true); } },
      { ms: 7000, cap: '<b>Difficulty</b> unlocks more knobs: Medium adds Wet/Dry, Hard adds Type, Pro adds Tone. <b>Custom</b> lets you pick. Locked knobs can vary each round or stay fixed, and <b>Parameter Ranges</b> limits the targets.', audio: Patch.fx(fx(T), opt),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1750)); diff(g, i, true); view(g, W, H, T, acc.a2, 0.35); knobs(g, W, H, U, LADDER[i]); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.fx(fx(T), opt) }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> and press <b>New Round</b>.', audio: Patch.fx(fx(T), opt),
        draw(g, W, H) { diff(g, 0); view(g, W, H, T, acc.a2); knobs(g, W, H, T, LADDER[0]); } },
    ];
  }

  K.define('distortion-master', {
    title: 'Distortion Master', sub: 'Match a hidden distortion by ear.',
    chips: ['Easy to Pro, or Custom', '4 distortion types'], height: 270,
    colors: ['#cf5a3c', '#e8826a'], steps,
  });
})();
