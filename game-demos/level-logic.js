/* Level Logic — "How to play" demo (pink noise). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, tag, label, roundRect, rgba, GREY } = K;
  const SETS = { easy: [3, 6, 9, 12], medium: [2, 3, 6, 9], hard: [1, 2, 3, 6], expert: [0.5, 1, 2, 3] };
  const fmt = v => (v > 0 ? '+' : '−') + Math.abs(v);

  function steps(acc) {
    const settings = (g, focus, s) => {
      const x = UI.group(g, 14, 18, 'DIFFICULTY', ['Easy', 'Medium', 'Hard', 'Expert'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
      UI.group(g, x, 18, 'DIRECTION', ['Both', 'Up Only', 'Down Only'], s.dir == null ? 1 : s.dir, focus ? focus === 'dir' : undefined, acc);
    };
    const meters = (g, W, H, db, isB, showB) => {
      const top = 40, bot = H - 72, mh = bot - top, cx = W / 2;
      [['A', 0, cx - 70], ['B', db, cx + 30]].forEach(([n, v, x]) => {
        const on = (n === 'B') === isB, lvl = 0.5 + v / 12 * 0.4, hide = n === 'B' && !showB;
        g.fillStyle = 'rgba(236,230,211,0.05)'; roundRect(g, x, top, 40, mh, 6); g.fill();
        g.fillStyle = hide ? 'rgba(236,230,211,0.12)' : rgba(on ? acc.a2 : GREY, on ? 0.9 : 0.45);
        const h = mh * (hide ? 0.5 : lvl); roundRect(g, x, bot - h, 40, h, 6); g.fill();
        if (hide) label(g, '?', x + 20, bot - h - 12, acc.a2, 16, 'center', '600');
        label(g, n, x - 14, top + 10, on ? '#ece6d3' : GREY, 13, 'center', '600');
      });
    };
    const pad = (g, W, H, vals, hi, st) => pads(g, W, H, vals.map(fmt), hi, st, acc.a, acc.a2);
    const E = SETS.easy;
    return [
      { ms: 4400, cap: 'Level Logic plays <b>A</b>, the original, and <b>B</b>, the same sound at a different level. Flip between them with Space or D.', audio: Patch.levelAB(6, 1000),
        draw(g, W, H, p, ms) { settings(g, null, {}); meters(g, W, H, 6, Math.floor(ms / 1000) % 2 === 1, true); pad(g, W, H, E, -1); } },
      { ms: 7200, cap: 'Your job: say how many <b>dB</b> B changed. On Easy the steps are +3, +6, +9 and +12 dB. Here they are one by one.',
        audio: Patch.seq(E.map(v => ({ ms: 1800, patch: Patch.levelAB(v, 450) }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1800)); settings(g, null, {}); meters(g, W, H, E[i], Math.floor(ms / 450) % 2 === 1, true); pad(g, W, H, E, i); } },
      { ms: 5000, cap: 'Now a mystery change. <b>How much louder is B?</b> Click a pad or press its number key.', audio: Patch.levelAB(9, 1000),
        draw(g, W, H, p, ms) { settings(g, null, {}); meters(g, W, H, 9, Math.floor(ms / 1000) % 2 === 1, false); pad(g, W, H, E, -1); } },
      { ms: 3600, cap: 'That was <b>+9 dB</b>. The meter shows the answer, and the next round starts by itself.', audio: Patch.levelAB(9, 1000),
        draw(g, W, H, p, ms) { settings(g, null, {}); meters(g, W, H, 9, Math.floor(ms / 1000) % 2 === 1, true); pad(g, W, H, E, 2, 'ok'); } },
      { ms: 7600, cap: '<b>Difficulty</b> shrinks the steps: Easy 3–12 dB, Medium 2–9, Hard 1–6 and Expert 0.5–3 dB. You’ll hear the smallest step of each.',
        audio: Patch.seq(['easy', 'medium', 'hard', 'expert'].map(k => ({ ms: 1900, patch: Patch.levelAB(SETS[k][0], 475) }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1900)), k = ['easy', 'medium', 'hard', 'expert'][i]; settings(g, 'diff', { diff: i }); meters(g, W, H, SETS[k][0], Math.floor(ms / 475) % 2 === 1, true); pad(g, W, H, SETS[k], 0); } },
      { ms: 5600, cap: '<b>Direction</b>: Up Only, Down Only, or <b>Both</b>, where B can also be quieter and the pads include cuts.', audio: Patch.levelAB(-6, 1000),
        draw(g, W, H, p, ms) { settings(g, 'dir', { dir: 0 }); meters(g, W, H, -6, Math.floor(ms / 1000) % 2 === 1, true); pad(g, W, H, [-12, -9, -6, -3, 3, 6, 9, 12], 2); } },
      { ms: 4800, cap: 'Stuck? <b>Skip</b> reveals the answer. <b>P</b> pauses and <b>F</b> restarts the clip.', audio: Patch.levelAB(3, 1000),
        draw(g, W, H, p, ms) { UI.buttons(g, 14, 22, ['▶ Play', '❚❚ Pause', '↻ Restart', 'Skip →'], ms > 1500 ? 3 : 0, 'TRANSPORT', acc); meters(g, W, H, 3, Math.floor(ms / 1000) % 2 === 1, ms > 2500); pad(g, W, H, E, ms > 2500 ? 0 : -1, ms > 2500 ? 'ok' : null); } },
      UI.sourceStep(acc, { names: ['Pink', 'One-Shots', 'Loops', 'Upload Folder'], audio: Patch.levelAB(6, 1000) }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> with <b>Up Only</b> and press <b>Play</b>.', audio: Patch.levelAB(12, 1000),
        draw(g, W, H, p, ms) { settings(g, null, {}); meters(g, W, H, 12, Math.floor(ms / 1000) % 2 === 1, true); pad(g, W, H, E, 3, 'ok'); } },
    ];
  }

  K.define('level-logic', {
    title: 'Level Logic', sub: 'Hear how many dB louder or quieter a sound got.',
    chips: ['Easy to Expert', 'Up / Down / Both'], height: 250,
    colors: ['#d6a232', '#e9c26b'], steps,
  });
})();
