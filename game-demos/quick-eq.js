/* Quick EQ — "How to play" demo (pink noise). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, eqGrid, eqCurve, tag, label, roundRect, rgba, check, TGT, GREY } = K;

  function steps(acc) {
    const peak = (f, g, q) => ({ type: 'peaking', freq: f, gain: g, Q: q || 0.8 });
    const T = [peak(1000, 10)];
    const pairs = { // [A (correct), B (decoy)] per difficulty
      easy: [T, [peak(1000, -10)]],
      medium: [T, [peak(1000, 4)]],
      hard: [T, [peak(1000, 6)]],
    };
    const panel = (g, x, y, w, h, bands, name, opt) => {
      const o = opt || {};
      g.save(); g.globalAlpha = o.dim ? 0.4 : 1;
      g.strokeStyle = o.ok ? '#8fbf7f' : 'rgba(236,230,211,0.14)'; g.lineWidth = o.ok ? 2 : 1;
      roundRect(g, x, y, w, h, 8); g.stroke();
      eqGrid(g, x + 6, y + 6, w - 12, h - 12);
      if (o.hidden) label(g, '?', x + w / 2, y + h / 2, acc.a2, 26, 'center', '600');
      else eqCurve(g, x + 6, y + 6, w - 12, h - 12, bands, o.ok ? TGT : acc.a2);
      tag(g, name, x + 12, y + 20, acc.a2);
      g.restore();
      if (o.ok) check(g, x + w - 20, y + 20, true);
    };
    const two = (g, W, H, A, B, opt) => {
      const o = opt || {}, top = o.top || 44, w = (W - 40) / 2, h = H - top - 10;
      panel(g, 14, top, w, h, A, 'A', { ok: o.ok, hidden: o.hidden });
      panel(g, 26 + w, top, w, h, B, 'B', { dim: o.ok, hidden: o.hidden });
    };
    const settings = (g, focus, s) => {
      let x = UI.group(g, 14, 18, 'CURVES', ['Show', 'Hide'], s.hide ? 1 : 0, focus ? focus === 'curves' : undefined, acc);
      x = UI.group(g, x, 18, 'BANDS', ['1', '2', '3'], (s.bands || 1) - 1, focus ? focus === 'bands' : undefined, acc);
      UI.group(g, x, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
    };
    const multi = n => [[peak(250, 9)], [peak(250, 9), peak(4000, -8)], [peak(250, 9), peak(1500, -7), { type: 'highshelf', freq: 6000, gain: 8 }]][n - 1];
    const multiDecoy = n => multi(n).map(b => ({ ...b, gain: -b.gain }));
    return [
      { ms: 4400, cap: 'Quick EQ plays a <b>TARGET</b>: pink noise with an EQ on it. Two curves appear, and only one is the real one.', audio: Patch.eq(T),
        draw(g, W, H) { settings(g, null, {}); two(g, W, H, ...pairs.easy); } },
      { ms: 5200, cap: 'Flip between <b>TARGET</b> and <b>DRY</b> (Space or D) to hear exactly what the EQ is doing.', audio: Patch.abToggle(T, 1300),
        draw(g, W, H, p, ms) { const on = Math.floor(ms / 1300) % 2 === 0; const w = tag(g, 'TARGET', 14, 18, TGT, on); tag(g, 'DRY', 20 + w, 18, GREY, !on); two(g, W, H, ...pairs.easy); } },
      { ms: 4200, cap: 'You heard a boost, so pick <b>A</b>. Click a curve or press <b>1</b> / <b>2</b>. The next round starts by itself.', audio: Patch.eq(T),
        draw(g, W, H, p) { settings(g, null, {}); two(g, W, H, ...pairs.easy, { ok: p > 0.15 }); } },
      { ms: 6900, cap: '<b>Difficulty</b> sets how alike the two curves are. Easy: a boost against a cut. Medium and Hard: same direction, closer and closer in size.', audio: Patch.eq(T),
        draw(g, W, H, p, ms) { const i = Math.min(2, Math.floor(ms / 2300)), k = ['easy', 'medium', 'hard'][i]; settings(g, 'diff', { diff: i }); two(g, W, H, ...pairs[k]); } },
      { ms: 6900, cap: '<b>Bands</b>: put 1, 2 or 3 EQ bands in each curve for a more complex puzzle.', audio: Patch.seq([1, 2, 3].map(n => ({ ms: 2300, patch: Patch.eq(multi(n)) }))),
        draw(g, W, H, p, ms) { const n = Math.min(3, 1 + Math.floor(ms / 2300)); settings(g, 'bands', { bands: n }); two(g, W, H, multi(n), multiDecoy(n)); } },
      { ms: 5200, cap: 'Set <b>EQ Curves</b> to <b>Hide</b> to judge by ear alone. The curves are revealed after you answer.', audio: Patch.eq(T),
        draw(g, W, H, p) { settings(g, 'curves', { hide: true }); two(g, W, H, ...pairs.easy, { hidden: p < 0.7, ok: p >= 0.7 }); } },
      UI.sourceStep(acc, { names: ['Pink Noise', 'One-Shots', 'Loops', 'Upload Folder'], audio: Patch.eq(T) }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> with <b>1 band</b> and the curves showing, then press <b>Play</b>.', audio: Patch.eq(T),
        draw(g, W, H) { settings(g, null, {}); two(g, W, H, ...pairs.easy, { ok: true }); } },
    ];
  }

  K.define('quick-eq', {
    title: 'Quick EQ', sub: 'Two EQ curves, one sound. Pick the curve you hear.',
    chips: ['1–3 bands', 'Easy / Medium / Hard', 'Show or hide curves'], height: 250,
    colors: ['#7c8fb0', '#a3b3cd'], steps,
  });
})();
