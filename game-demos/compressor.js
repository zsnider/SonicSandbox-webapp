/* Compressor — "How to play" demo (pink-noise hits). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, transferPlot, autoMakeup, tag, label, ease, clamp01, lerp, lerpLog, TGT } = K;
  const KNOBS = [
    ['threshold', 'Threshold', v => (v + 60) / 60, v => `${v.toFixed(0)} dB`],
    ['ratio', 'Ratio', v => Math.log(v) / Math.log(20), v => `${v.toFixed(1)}:1`],
    ['attack', 'Attack', v => Math.log(v / 0.1) / Math.log(2000), v => `${v.toFixed(0)} ms`],
    ['release', 'Release', v => Math.log(v / 5) / Math.log(160), v => `${v.toFixed(0)} ms`],
    ['knee', 'Knee', v => v / 24, v => `${v.toFixed(0)} dB`],
    ['makeup', 'Makeup', v => v / 24, v => `+${v.toFixed(1)} dB`],
  ];
  const LADDER = [['Easy', ['threshold', 'makeup']], ['Medium', ['threshold', 'ratio', 'makeup']], ['Hard', ['threshold', 'ratio', 'attack', 'makeup']], ['Pro', ['threshold', 'ratio', 'attack', 'release', 'makeup']]];

  function steps(acc) {
    const mk = s => ({ ...s, makeup: autoMakeup(s) });
    const base = { ratio: 6, attack: 10, release: 100, knee: 6 };
    const T = mk({ ...base, threshold: -28 }), U = { ...base, threshold: -20, makeup: 0 }, UF = { ...base, threshold: -26, makeup: T.makeup - 0.5 };
    const diff = (g, i, focus) => UI.group(g, 14, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard', 'Pro', 'Custom'], i, focus, acc);
    const knobs = (g, W, H, s, active, focusKey) => {
      const n = KNOBS.length, w = (W - 28) / n, cy = H / 2 + 6;
      KNOBS.forEach(([k, name, norm, fmt], i) => UI.knob(g, 14 + w * (i + 0.5), cy, Math.min(26, w / 3), norm(s[k]), name, fmt(s[k]), acc.a2, !active.includes(k), focusKey === k));
    };
    const plot = (g, W, H, curves) => { g.save(); g.translate(0, 34); transferPlot(g, W, H - 34, curves); g.restore(); };
    const tri = t => 0.5 - 0.5 * Math.cos(t * 1.15), sweepT = t => lerp(-10, -40, tri(t));
    return [
      { ms: 5000, cap: 'Compressor hides a compressor on the <b>TARGET</b>. Turn <b>your knobs</b> until yours sounds the same. On <b>Easy</b> only Threshold and Makeup are unlocked; the rest already match.', audio: Patch.comp(() => T),
        draw(g, W, H) { diff(g, 0); knobs(g, W, H, U, LADDER[0][1]); } },
      { ms: 5600, cap: 'Everything above the <b>threshold</b> gets turned down. Lower it and more of the sound is squashed. Listen as it sweeps from −10 to −40 dB.', audio: Patch.comp(t => mk({ ...base, threshold: sweepT(t) })),
        draw(g, W, H, p, ms) { diff(g, 0); plot(g, W, H, [{ s: { ...base, threshold: sweepT(ms / 1000), makeup: 0 }, color: acc.a2, thr: true }]); } },
      { ms: 4800, cap: '<b>Makeup</b> gain turns the result back up afterwards, so you can match the target’s loudness.', audio: Patch.comp(t => ({ ...T, makeup: T.makeup * ease(clamp01(t / 3)) })),
        draw(g, W, H, p, ms) { diff(g, 0); const m = T.makeup * ease(clamp01(ms / 3000)); plot(g, W, H, [{ s: { ...T, makeup: m }, color: acc.a2, thr: true }]); tag(g, `MAKEUP +${m.toFixed(1)} dB`, W - 150, 18, acc.a2, true); } },
      { ms: 5400, cap: 'Flip <b>TARGET</b> and <b>YOURS</b> with Space, and press <b>D</b> for the dry signal. The gain-reduction meters show how hard each one is working.', audio: Patch.compSwap(T, U, 1300),
        draw(g, W, H, p, ms) { const t = Math.floor(ms / 1300) % 2 === 0; diff(g, 0); plot(g, W, H, [{ s: U, color: acc.a2, alpha: t ? 0.35 : 1, thr: true }]); const w = tag(g, 'TARGET', W - 160, 18, TGT, t); tag(g, 'YOURS', W - 154 + w, 18, acc.a2, !t); } },
      { ms: 4600, cap: '<b>Check Match</b> (Enter) reveals the target curve. You’re scored on how closely the two curves line up. Then press <b>New Round</b>.', audio: Patch.comp(() => UF),
        draw(g, W, H, p) { diff(g, 0); plot(g, W, H, [{ s: T, color: TGT }, { s: UF, color: acc.a2 }]); if (p > 0.2) tag(g, 'Score 91', W - 90, 18, '#8fbf7f', true); } },
      { ms: 7200, cap: '<b>Difficulty</b> unlocks more knobs: Medium adds Ratio, Hard adds Attack, Pro adds Release. <b>Custom</b> lets you pick any mix.',
        audio: Patch.comp(() => T),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1800)); diff(g, i, true); knobs(g, W, H, U, LADDER[i][1]); } },
      { ms: 6400, cap: '<b>Locked</b> knobs can <b>Vary Each Round</b> (random, but always matched for you) or stay <b>Fixed to Defaults</b>. <b>Parameter Ranges</b> limits how far each target can go.', audio: Patch.comp(() => T),
        draw(g, W, H, p, ms) { UI.group(g, 14, 18, 'LOCKED', ['Vary Each Round', 'Fixed to Defaults'], ms > 2200 ? 1 : 0, true, acc);
          const y0 = 64, rows = [['Threshold', -40, -10, -60, 0, '−40 to −10 dB'], ['Ratio', 2, 10, 1.5, 20, '2:1 to 10:1'], ['Attack', 20, 120, 0.1, 200, '20 to 120 ms'], ['Release', 50, 400, 5, 800, '50 to 400 ms']];
          rows.forEach((r, i) => UI.rangeRow(g, 24, y0 + i * 36, W - 48, r[0], r[1], r[2], r[3], r[4], r[5], acc, ms > 3200 && i === 0)); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.comp(() => T),
        cap: 'Compression is easiest to hear on punchy sounds. Try <b>One-shots</b> or <b>Loops</b>, or <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.' }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> and press <b>New Round</b>.', audio: Patch.comp(() => T),
        draw(g, W, H) { diff(g, 0); knobs(g, W, H, UF, LADDER[0][1]); } },
    ];
  }

  K.define('compressor', {
    title: 'Compressor', sub: 'Match a hidden compressor by ear.',
    chips: ['Easy to Pro, or Custom', '6 parameters', 'Transfer curve reveal'], height: 260,
    colors: ['#e0855a', '#eca784'], steps,
  });
})();
