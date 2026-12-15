/* Delay Master — "How to play" demo (pink-noise hits). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, tag, label, roundRect, rgba, lerp, TGT, GREY } = K;

  function steps(acc) {
    const T = { time: 380, feedback: 45, wet: 45 }, U = { time: 250, feedback: 30, wet: 30 }, UF = { time: 360, feedback: 42, wet: 45 };
    const fx = q => [{ fx: 'delay', p: q }];
    const live = fn => Patch.fx(fx(fn(0)), { live: t => [fn(t)] });
    const diff = (g, i, focus) => UI.group(g, 14, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard'], i, focus, acc);
    // Echo timeline: the hit, then echoes every `time` ms fading by `feedback`, at `wet` level
    const echoes = (g, W, H, q, color, alpha, dx) => {
      const x0 = 30, y0 = 50, w = W - 50, h = H - 108, span = 2200, base = y0 + h;
      g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
      g.strokeStyle = 'rgba(236,230,211,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, base); g.lineTo(x0 + w, base); g.stroke();
      g.fillStyle = 'rgba(236,230,211,0.8)'; g.fillRect(x0, base - h, 6, h);
      for (let n = 1; n < 30; n++) { const t = n * q.time; if (t > span) break; const a = (q.wet / 100) * Math.pow(q.feedback / 100, n - 1); if (a < 0.02) break; g.fillStyle = color; g.fillRect(x0 + t / span * w + (dx || 0), base - h * a, 6, h * a); }
      if (!dx) [0, 500, 1000, 1500, 2000].forEach(ms => label(g, ms + ' ms', x0 + ms / span * w, base + 12, 'rgba(236,230,211,0.3)', 9, 'left'));
      g.restore();
    };
    const knobs = (g, W, H, q, focus) => {
      const ks = [['time', 'Delay Time', (q.time - 50) / 700, Math.round(q.time) + ' ms'], ['feedback', 'Feedback', q.feedback / 90, Math.round(q.feedback) + '%'], ['wet', 'Wet/Dry', q.wet / 100, Math.round(q.wet) + '%']];
      const w = (W - 28) / 3; ks.forEach(([k, n, v, t], i) => UI.knob(g, 14 + w * (i + 0.5), H - 64, 20, v, n, t, acc.a2, false, focus === k));
    };
    const tri = t => 0.5 - 0.5 * Math.cos(t * 1.1);
    return [
      { ms: 5000, cap: 'Delay Master hides a delay (echo) on the <b>TARGET</b>. Match its <b>Delay Time</b>, <b>Feedback</b> and <b>Wet/Dry</b> by ear. These are pink-noise hits so you can hear the echoes.', audio: Patch.fx(fx(T)),
        draw(g, W, H) { diff(g, 0); echoes(g, W, H - 70, T, TGT); knobs(g, W, H, U); label(g, '?', W / 2, 80, TGT, 22, 'center', '600'); } },
      { ms: 5600, cap: '<b>Delay Time</b> is the gap between the sound and each echo, from a quick slap to a long repeat.', audio: live(t => ({ ...T, time: lerp(120, 650, tri(t)) })),
        draw(g, W, H, p, ms) { const q = { ...T, time: lerp(120, 650, tri(ms / 1000)) }; diff(g, 0); echoes(g, W, H - 70, q, acc.a2); knobs(g, W, H, q, 'time'); } },
      { ms: 5600, cap: '<b>Feedback</b> sets how many echoes repeat before they fade away.', audio: live(t => ({ ...T, feedback: lerp(10, 80, tri(t)) })),
        draw(g, W, H, p, ms) { const q = { ...T, feedback: lerp(10, 80, tri(ms / 1000)) }; diff(g, 0); echoes(g, W, H - 70, q, acc.a2); knobs(g, W, H, q, 'feedback'); } },
      { ms: 5200, cap: '<b>Wet/Dry</b> sets how loud the echoes are against the original.', audio: live(t => ({ ...T, wet: lerp(15, 70, tri(t)) })),
        draw(g, W, H, p, ms) { const q = { ...T, wet: lerp(15, 70, tri(ms / 1000)) }; diff(g, 0); echoes(g, W, H - 70, q, acc.a2); knobs(g, W, H, q, 'wet'); } },
      { ms: 5600, cap: 'Flip <b>TARGET</b> and <b>YOURS</b> with Space, and press <b>D</b> for the dry sound. When they match, press <b>Check Match</b> (Enter).', audio: Patch.fxSwap(fx(T), fx(U), 2200),
        draw(g, W, H, p, ms) { const t = Math.floor(ms / 2200) % 2 === 0; diff(g, 0); echoes(g, W, H - 70, U, acc.a2, t ? 0.3 : 1); knobs(g, W, H, U); const w = tag(g, 'TARGET', W - 160, 18, TGT, t); tag(g, 'YOURS', W - 154 + w, 18, acc.a2, !t); } },
      { ms: 4600, cap: '<b>Check Match</b> reveals the target settings and its echo pattern next to yours.', audio: Patch.fx(fx(UF)),
        draw(g, W, H, p) { diff(g, 0); echoes(g, W, H - 70, T, TGT, 0.6); echoes(g, W, H - 70, UF, acc.a2, 1, 7); knobs(g, W, H, UF); if (p > 0.2) tag(g, 'Score 90', W - 90, 18, '#8fbf7f', true); } },
      { ms: 6800, cap: '<b>Difficulty</b> widens the target ranges: Easy keeps delay between 100 and 600 ms; Hard goes from 50 to 750 ms. Click a parameter under <b>Params</b> to lock and reveal it for an easier round.', audio: Patch.fx(fx(T)),
        draw(g, W, H, p, ms) { const i = Math.min(2, Math.floor(ms / 2000)); diff(g, i, true); UI.group(g, 14, 48, 'PARAMS', ['Delay Time', 'Feedback', 'Wet/Dry'], ms > 4500 ? [0, 2] : [0, 1, 2], ms > 4500, acc);
          const rows = [[100, 600], [75, 700], [50, 750]][i]; UI.rangeRow(g, 24, 100, W - 48, 'Delay Time', rows[0], rows[1], 50, 750, `${rows[0]}–${rows[1]} ms`, acc, true);
          const fb = [[20, 70], [10, 80], [5, 88]][i]; UI.rangeRow(g, 24, 136, W - 48, 'Feedback', fb[0], fb[1], 0, 90, `${fb[0]}–${fb[1]}%`, acc);
          const wt = [[20, 60], [15, 70], [10, 80]][i]; UI.rangeRow(g, 24, 172, W - 48, 'Wet/Dry', wt[0], wt[1], 0, 100, `${wt[0]}–${wt[1]}%`, acc); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.fx(fx(T)),
        cap: 'Echoes are easiest to hear on short sounds. Try <b>One-shots</b>, use <b>Loops</b> for real music, or <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.' }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> and press <b>New Round</b>.', audio: Patch.fx(fx(T)),
        draw(g, W, H) { diff(g, 0); echoes(g, W, H - 70, T, acc.a2); knobs(g, W, H, T); } },
    ];
  }

  K.define('delay-master', {
    title: 'Delay Master', sub: 'Match a hidden echo by ear.',
    chips: ['Delay time', 'Feedback', 'Wet/Dry'], height: 260,
    colors: ['#d9823b', '#eaa266'], steps,
  });
})();
