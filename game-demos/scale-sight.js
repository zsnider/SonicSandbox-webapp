/* Scale Sight — "How to play" demo (synthesized notes). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, grandStaff, label, tag, rgba } = K;
  const SC = { 'Major': [0, 2, 4, 5, 7, 9, 11, 12], 'Natural Minor': [0, 2, 3, 5, 7, 8, 10, 12], 'Harmonic Minor': [0, 2, 3, 5, 7, 8, 11, 12], 'Melodic Minor': [0, 2, 3, 5, 7, 9, 11, 12] };

  function steps(acc) {
    const notes = (root, s) => SC[s].map(i => root + i);
    const play = (root, s) => Patch.notes(notes(root, s).map((m, i) => ({ t: i * 0.3, m, d: 0.36 })));
    const types = (g, on, focus) => UI.group(g, 14, 18, 'SCALE TYPES', ['Major', 'Natural Minor', 'Harmonic Minor', 'Melodic Minor'], on, focus, acc);
    // Staff with the scale type shown. hlAcc: highlight notes with accidentals; hlRoot: highlight the roots
    const staff = (g, W, H, root, s, opt) => {
      const o = opt || {}, top = 38, h = H - top - 74, ns = notes(root, s);
      UI.well(g, 14, top, W - 28, h);
      grandStaff(g, 24, top + 6, W - 48, h - 12, ns.map((m, i) => {
        const sharp = K.spell(m).acc;
        const c = o.hlRoot && (i === 0 || i === ns.length - 1) ? '#8fbf7f' : o.hlAcc && sharp ? acc.a2 : '#ece6d3';
        return { m, x: i / (ns.length - 1), color: c };
      }));
      tag(g, s.toUpperCase(), W - 30 - s.length * 8, top + 14, acc.a2, true);
    };
    const pad = (g, W, H, keys, hi, st) => pads(g, W, H, keys, hi, st, acc.a, acc.a2);
    const KEYS = ['C', 'D', 'G', 'A'];
    return [
      { ms: 4600, cap: 'Scale Sight shows a scale on the grand staff, and tells you its type. Your job: name its <b>key</b> (the root note).', audio: play(62, 'Major'),
        draw(g, W, H) { types(g, [0]); staff(g, W, H, 62, 'Major'); pad(g, W, H, KEYS, -1); } },
      { ms: 5000, cap: 'Read the <b>accidentals</b>. Two sharps, <b>F♯</b> and <b>C♯</b>, on a major scale means it starts on <b>D</b>.', audio: play(62, 'Major'),
        draw(g, W, H) { types(g, [0]); staff(g, W, H, 62, 'Major', { hlAcc: true }); pad(g, W, H, KEYS, -1); } },
      { ms: 4200, cap: 'Click the key from the <b>four choices</b> (or press 1–4). The root notes light up after you answer. Press Enter or click to move on.', audio: play(62, 'Major'),
        draw(g, W, H, p) { types(g, [0]); staff(g, W, H, 62, 'Major', { hlRoot: p > 0.2 }); pad(g, W, H, KEYS, 1, p > 0.2 ? 'ok' : null); } },
      { ms: 7200, cap: 'Use <b>Scale Types</b> to mix in Natural Minor, Harmonic Minor and Melodic Minor scales. The type is always shown, so you only find the key.',
        audio: Patch.seq([{ ms: 2400, patch: play(64, 'Natural Minor') }, { ms: 2400, patch: play(57, 'Harmonic Minor') }, { ms: 2400, patch: play(57, 'Melodic Minor') }]),
        draw(g, W, H, p, ms) { const i = Math.min(2, Math.floor(ms / 2400)), [r, s] = [[64, 'Natural Minor'], [57, 'Harmonic Minor'], [57, 'Melodic Minor']][i]; types(g, [0, 1, 2, 3].slice(0, i + 2), true); staff(g, W, H, r, s, { hlAcc: true }); pad(g, W, H, ['E', 'A', 'B', 'G'], -1); } },
      { ms: 4400, cap: 'Ready? Start with <b>Major</b> only, and close this to begin.', audio: play(67, 'Major'),
        draw(g, W, H) { types(g, [0]); staff(g, W, H, 67, 'Major', { hlAcc: true }); pad(g, W, H, ['C', 'D', 'G', 'F'], 2); } },
    ];
  }

  K.define('scale-sight', {
    title: 'Scale Sight', sub: 'Read a scale on the staff and name its key.',
    chips: ['Major and 3 minor scales', '4 choices per round'], height: 270,
    hint: 'Demo uses a simple synth sound. Click a segment of the progress bar to jump to that part.',
    colors: ['#3f8f8a', '#70bab4'], steps,
  });
})();
