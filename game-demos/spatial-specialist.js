/* Spatial Specialist — "How to play" demo (pink noise). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, tag, label, roundRect, rgba, ease, TGT, GREY } = K;

  function steps(acc) {
    const Y = H => H / 2 + 18;
    const field = (g, W, H) => {
      const x0 = 30, x1 = W - 30, y = Y(H);
      g.strokeStyle = 'rgba(236,230,211,0.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      for (let i = 0; i <= 8; i++) { const x = x0 + (x1 - x0) * i / 8; g.strokeStyle = i === 4 ? 'rgba(236,230,211,0.35)' : 'rgba(236,230,211,0.12)'; g.beginPath(); g.moveTo(x, y - (i === 4 ? 12 : 6)); g.lineTo(x, y + (i === 4 ? 12 : 6)); g.stroke(); }
      ['L', 'C', 'R'].forEach((t, i) => label(g, t, x0 + (x1 - x0) * i / 2, y + 30, 'rgba(236,230,211,0.45)', 12, 'center', '600'));
      return v => x0 + (v + 1) / 2 * (x1 - x0);
    };
    const source = (g, x, y, c) => { const gr = g.createRadialGradient(x, y, 0, x, y, 34); gr.addColorStop(0, rgba(c, 0.55)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 34, 0, Math.PI * 2); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); };
    const spread = (g, X, w, y, c) => { const a = X(-w), b = X(w), gr = g.createLinearGradient(a - 8, 0, b + 8, 0); gr.addColorStop(0, rgba(c, 0.15)); gr.addColorStop(0.5, rgba(c, 0.6)); gr.addColorStop(1, rgba(c, 0.15)); g.fillStyle = gr; roundRect(g, a - 8, y - 16, b - a + 16, 32, 16); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(X(0), y, 5, 0, Math.PI * 2); g.fill(); };
    const handle = (g, x, y, c) => { g.fillStyle = c; g.strokeStyle = '#0a0d0b'; g.lineWidth = 2; roundRect(g, x - 7, y - 16, 14, 32, 4); g.fill(); g.stroke(); };
    const mode = (g, i, focus) => UI.group(g, 14, 18, 'GAME MODE', ['↔ Panning', '⟺ Width'], i, focus, acc);
    const TP = -0.6, GP = -0.5, TW = 0.7, GW = 0.6, sweep = t => Math.sin(t * 1.6), breathe = t => 0.5 - 0.5 * Math.cos(t * 1.4);
    return [
      { ms: 4200, cap: 'Spatial Specialist trains your stereo hearing. A sound can sit anywhere between your <b>left</b> and <b>right</b> speakers. Headphones help.', audio: Patch.pan(sweep),
        draw(g, W, H, p, ms) { mode(g, 0); const X = field(g, W, H); source(g, X(sweep(ms / 1000)), Y(H), acc.a2); } },
      { ms: 4800, cap: 'In <b>Panning</b> mode each round places it somewhere. Toggle <b>Center</b> (Space or D) to compare against the middle.', audio: Patch.pan(t => Math.floor(t / 1.2) % 2 === 0 ? TP : 0),
        draw(g, W, H, p, ms) { mode(g, 0); const X = field(g, W, H), c = Math.floor(ms / 1200) % 2 === 1; source(g, X(c ? 0 : TP), Y(H), c ? GREY : acc.a2); const w = tag(g, 'PANNED', W - 170, 18, acc.a2, !c); tag(g, 'CENTER', W - 164 + w, 18, GREY, c); } },
      { ms: 4600, cap: '<b>Drag the handle</b> or click the field where you hear it. The target appears, and the closer you are, the more points.', audio: Patch.pan(() => TP),
        draw(g, W, H, p) { mode(g, 0); const X = field(g, W, H), v = GP * ease(Math.min(1, p * 2)); handle(g, X(v), Y(H), acc.a2); if (p > 0.55) { source(g, X(TP), Y(H), TGT); handle(g, X(GP), Y(H), acc.a2); tag(g, '+92 pts', W - 90, 18, '#8fbf7f', true); label(g, 'Target L 60', X(TP), Y(H) - 38, TGT, 10, 'center'); } } },
      { ms: 4800, cap: 'Switch to <b>Width</b> mode to judge how spread out a sound is: from <b>mono</b> (a single point) to <b>full stereo</b>.', audio: Patch.width(breathe),
        draw(g, W, H, p, ms) { mode(g, 1, true); const X = field(g, W, H), v = breathe(ms / 1000); spread(g, X, v, Y(H), acc.a2); label(g, Math.round(v * 100) + '% wide', W / 2, Y(H) - 38, acc.a2, 12, 'center', '600'); } },
      { ms: 4800, cap: 'Here <b>Mono Ref</b> (Space or D) gives you a mono version to compare against.', audio: Patch.width(t => Math.floor(t / 1.2) % 2 === 0 ? TW : 0),
        draw(g, W, H, p, ms) { mode(g, 1); const X = field(g, W, H), m = Math.floor(ms / 1200) % 2 === 1; spread(g, X, m ? 0 : TW, Y(H), m ? GREY : acc.a2); const w = tag(g, 'WIDE', W - 170, 18, acc.a2, !m); tag(g, 'MONO REF', W - 164 + w, 18, GREY, m); } },
      { ms: 4600, cap: '<b>Drag the spread</b> to the width you hear, then compare with the target.', audio: Patch.width(() => TW),
        draw(g, W, H, p) { mode(g, 1); const X = field(g, W, H), v = GW * ease(Math.min(1, p * 2)); if (p > 0.55) spread(g, X, TW, Y(H), TGT); g.fillStyle = rgba(acc.a, 0.3); g.fillRect(X(-v), Y(H) - 3, X(v) - X(-v), 6); handle(g, X(-v), Y(H), acc.a2); handle(g, X(v), Y(H), acc.a2); label(g, p > 0.55 ? 'Target 70% · yours 60%' : `Your answer: ${Math.round(v * 100)}%`, W / 2, Y(H) - 38, p > 0.55 ? TGT : acc.a2, 10, 'center'); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.pan(() => TP) }),
      { ms: 4000, cap: 'Ready? Start with <b>Panning</b> on pink noise and press <b>Play</b>. <b>Enter</b> starts a new round.', audio: Patch.pan(() => TP),
        draw(g, W, H) { mode(g, 0); const X = field(g, W, H); source(g, X(TP), Y(H), acc.a2); } },
    ];
  }

  K.define('spatial-specialist', {
    title: 'Spatial Specialist', sub: 'Place sounds in the stereo field and judge their width.',
    chips: ['Panning', 'Width'], height: 230,
    colors: ['#8f7fc0', '#b4a8dc'], steps,
  });
})();
