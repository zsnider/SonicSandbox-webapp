/* Reverb Master — "How to play" demo (pink-noise hits). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, tag, label, roundRect, rgba, lerp, TGT } = K;
  const PARAMS = [['size', 'Room Size'], ['decay', 'Decay'], ['wet', 'Wet/Dry'], ['preDelay', 'Pre-Delay'], ['damping', 'Damping']];
  const LADDER = [['size'], ['size', 'decay'], ['size', 'decay', 'wet'], ['size', 'decay', 'wet', 'preDelay']];

  function steps(acc) {
    const T = { size: 0.7, decay: 2.6, preDelay: 20, damping: 0.4, wet: 0.5 }, U = { ...T, size: 0.3, decay: 1.2 }, UF = { ...T, size: 0.65, decay: 2.4 };
    const fx = q => [{ fx: 'reverb', p: q }];
    const live = fn => Patch.fx(fx(fn(0)), { live: t => [fn(t)] });
    const diff = (g, i, focus) => UI.group(g, 14, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard', 'Pro', 'Custom'], i, focus, acc);
    // Reverb tail: the hit, a pre-delay gap, then a decaying tail. Room size draws the room box.
    const tail = (g, W, H, q, color, alpha) => {
      const x0 = 30, y0 = 50, w = W - 60, h = H - 120, span = 4.5, base = y0 + h;
      g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
      g.strokeStyle = 'rgba(236,230,211,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, base); g.lineTo(x0 + w, base); g.stroke();
      g.fillStyle = 'rgba(236,230,211,0.85)'; g.fillRect(x0, y0, 5, h);
      const s0 = x0 + 5 + (q.preDelay / 1000) / span * w;
      const gr = g.createLinearGradient(s0, 0, x0 + w, 0); gr.addColorStop(0, rgba(color, 0.55)); gr.addColorStop(1, rgba(color, 0.55 * (1 - q.damping * 0.8)));
      g.fillStyle = gr; g.beginPath(); g.moveTo(s0, base);
      for (let i = 0; i <= 120; i++) { const t = i / 120 * (span - q.preDelay / 1000), x = s0 + t / span * w, a = q.wet * Math.exp(-6.9 * t / q.decay); g.lineTo(x, base - h * a); }
      g.lineTo(x0 + w, base); g.closePath(); g.fill();
      [0, 1, 2, 3, 4].forEach(s => label(g, s + ' s', x0 + s / span * w, base + 12, 'rgba(236,230,211,0.3)', 9, 'left'));
      // the "room"
      const rw = 40 + q.size * 90, rh = 20 + q.size * 40; g.strokeStyle = rgba(color, 0.7); g.lineWidth = 1.5; roundRect(g, W - 30 - rw, y0, rw, rh, 4); g.stroke(); label(g, 'ROOM', W - 30 - rw / 2, y0 + rh / 2, rgba(color, 0.9), 9, 'center', '600');
      g.restore();
    };
    const knobs = (g, W, H, q, active, focus) => {
      const norm = { size: q.size, decay: (q.decay - 0.2) / 7.8, wet: q.wet, preDelay: q.preDelay / 120, damping: q.damping };
      const txt = { size: Math.round(q.size * 100) + '%', decay: q.decay.toFixed(1) + ' s', wet: Math.round(q.wet * 100) + '%', preDelay: Math.round(q.preDelay) + ' ms', damping: Math.round(q.damping * 100) + '%' };
      const w = (W - 28) / 5; PARAMS.forEach(([k, n], i) => UI.knob(g, 14 + w * (i + 0.5), H - 62, 18, norm[k], n, txt[k], acc.a2, !active.includes(k), focus === k));
    };
    const tri = t => 0.5 - 0.5 * Math.cos(t * 1.1);
    return [
      { ms: 5000, cap: 'Reverb Master hides a reverb on the <b>TARGET</b>. Turn your knobs until your reverb sounds the same. On <b>Easy</b> only <b>Room Size</b> is unlocked.', audio: Patch.fx(fx(T)),
        draw(g, W, H) { diff(g, 0); tail(g, W, H - 70, T, TGT); knobs(g, W, H, U, LADDER[0]); label(g, '?', W / 2, 90, TGT, 22, 'center', '600'); } },
      { ms: 5800, cap: '<b>Room Size</b>: a small room sounds close and tight; a big hall sounds wide and distant.', audio: live(t => ({ ...T, size: lerp(0.1, 0.95, tri(t)), decay: lerp(0.6, 3.5, tri(t)) })),
        draw(g, W, H, p, ms) { const k = tri(ms / 1000), q = { ...T, size: lerp(0.1, 0.95, k), decay: lerp(0.6, 3.5, k) }; diff(g, 0); tail(g, W, H - 70, q, acc.a2); knobs(g, W, H, q, LADDER[0], 'size'); } },
      { ms: 5400, cap: '<b>Decay</b> is how long the tail rings out after the sound stops.', audio: live(t => ({ ...T, decay: lerp(0.5, 4.5, tri(t)) })),
        draw(g, W, H, p, ms) { const q = { ...T, decay: lerp(0.5, 4.5, tri(ms / 1000)) }; diff(g, 1); tail(g, W, H - 70, q, acc.a2); knobs(g, W, H, q, LADDER[1], 'decay'); } },
      { ms: 6000, cap: '<b>Pre-Delay</b> is the short gap before the reverb starts. <b>Damping</b> darkens the tail. <b>Wet/Dry</b> sets how much reverb you hear.', audio: live(t => ({ ...T, preDelay: lerp(0, 110, tri(t)), damping: lerp(0.1, 0.9, tri(t)) })),
        draw(g, W, H, p, ms) { const k = tri(ms / 1000), q = { ...T, preDelay: lerp(0, 110, k), damping: lerp(0.1, 0.9, k) }; diff(g, 4); tail(g, W, H - 70, q, acc.a2); knobs(g, W, H, q, ['preDelay', 'damping', 'wet'], ms < 3000 ? 'preDelay' : 'damping'); } },
      { ms: 6000, cap: 'Flip <b>TARGET</b> and <b>YOURS</b> with Space, and press <b>D</b> for the dry sound. When they match, press <b>Check Match</b> (Enter).', audio: Patch.fxSwap(fx(T), fx(U), 2200),
        draw(g, W, H, p, ms) { const t = Math.floor(ms / 2200) % 2 === 0; diff(g, 0); tail(g, W, H - 70, U, acc.a2, t ? 0.3 : 1); knobs(g, W, H, U, LADDER[0]); const w = tag(g, 'TARGET', W - 160, 18, TGT, t); tag(g, 'YOURS', W - 154 + w, 18, acc.a2, !t); } },
      { ms: 4400, cap: '<b>Check Match</b> reveals the target’s settings and tail next to yours. Then press <b>New Round</b>.', audio: Patch.fx(fx(UF)),
        draw(g, W, H, p) { diff(g, 0); tail(g, W, H - 70, T, TGT, 0.6); tail(g, W, H - 70, UF, acc.a2, 0.8); knobs(g, W, H, UF, LADDER[0]); if (p > 0.2) tag(g, 'Score 92', W - 90, 18, '#8fbf7f', true); } },
      { ms: 7200, cap: '<b>Difficulty</b> unlocks more knobs: Medium adds Decay, Hard adds Wet/Dry, Pro adds Pre-Delay. <b>Custom</b> lets you pick. Locked knobs can vary each round or stay fixed, and <b>Parameter Ranges</b> limits the targets.', audio: Patch.fx(fx(T)),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1800)); diff(g, i, true); tail(g, W, H - 70, T, acc.a2, 0.35); knobs(g, W, H, U, LADDER[i]); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.fx(fx(T)),
        cap: 'Reverb tails are easiest to hear on short sounds. Try <b>One-shots</b>, use <b>Loops</b> for real music, or <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.' }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> and press <b>New Round</b>.', audio: Patch.fx(fx(T)),
        draw(g, W, H) { diff(g, 0); tail(g, W, H - 70, T, acc.a2); knobs(g, W, H, T, LADDER[0]); } },
    ];
  }

  K.define('reverb-master', {
    title: 'Reverb Master', sub: 'Match a hidden reverb by ear.',
    chips: ['Easy to Pro, or Custom', '5 parameters'], height: 260,
    colors: ['#9a6fa8', '#bf9bcb'], steps,
  });
})();
