/* Scale Quiz — "How to play" demo (synthesized notes). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, grandStaff, label } = K;
  const SC = {
    'Major': [0, 2, 4, 5, 7, 9, 11, 12], 'Natural Minor': [0, 2, 3, 5, 7, 8, 10, 12], 'Harmonic Minor': [0, 2, 3, 5, 7, 8, 11, 12], 'Melodic Minor': [0, 2, 3, 5, 7, 9, 11, 12],
    'Major Pent.': [0, 2, 4, 7, 9, 12], 'Minor Pent.': [0, 3, 5, 7, 10, 12], 'Blues': [0, 3, 5, 6, 7, 10, 12], 'Dorian': [0, 2, 3, 5, 7, 9, 10, 12],
  };
  const SHORT = { 'Major': 'Major', 'Natural Minor': 'Nat. Minor', 'Harmonic Minor': 'Harm. Minor', 'Melodic Minor': 'Mel. Minor', 'Major Pent.': 'Maj. Pent', 'Minor Pent.': 'Min. Pent', 'Blues': 'Blues', 'Dorian': 'Dorian' };
  const LEVELS = [['Major', 'Natural Minor'], ['Major', 'Natural Minor', 'Harmonic Minor', 'Melodic Minor', 'Major Pent.', 'Minor Pent.']];
  const FLAT = { 'Natural Minor': true, 'Harmonic Minor': true, 'Melodic Minor': true, 'Minor Pent.': true, 'Blues': true, 'Dorian': true };

  function steps(acc) {
    const notes = (root, s, both) => { const up = SC[s].map(i => root + i); return both ? up.concat(up.slice(0, -1).reverse()) : up; };
    const play = (root, s, both, gap) => Patch.notes(notes(root, s, both).map((m, i) => ({ t: i * (gap || 0.26), m, d: 0.32 })));
    const settings = (g, focus, s) => {
      const x = UI.group(g, 14, 18, 'DIFFICULTY', ['Beginner', 'Intermediate', 'Advanced'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
      UI.group(g, x, 18, 'DIRECTION', ['Ascending ↑', 'Both ↕'], s.dir || 0, focus ? focus === 'dir' : undefined, acc);
    };
    const staff = (g, W, H, root, s, show, ms, gap, color) => {
      const top = 38, h = H - top - 74, ns = notes(root, s);
      UI.well(g, 14, top, W - 28, h);
      const now = ms == null ? -1 : Math.floor(ms / 1000 / (gap || 0.26));
      grandStaff(g, 24, top + 6, W - 48, h - 12, show ? ns.map((m, i) => ({ m, x: i / (ns.length - 1), color: i === now ? (color || acc.a2) : (color ? color : '#ece6d3'), flats: FLAT[s] })) : []);
      if (!show) label(g, '?', W / 2, top + h / 2, acc.a2, 26, 'center', '600');
    };
    const pad = (g, W, H, list, hi, st) => pads(g, W, H, list.map(s => SHORT[s] || s), hi, st, acc.a, acc.a2);
    const tour = ['Harmonic Minor', 'Major Pent.', 'Blues', 'Dorian'];
    return [
      { ms: 4000, cap: 'Scale Quiz plays a scale. Your job: name the <b>scale type</b>.', audio: play(60, 'Major'),
        draw(g, W, H) { settings(g, null, {}); staff(g, W, H, 60, 'Major', false); pad(g, W, H, LEVELS[0], -1); } },
      { ms: 3600, cap: 'The <b>Major</b> scale sounds bright and familiar…', audio: play(60, 'Major'),
        draw(g, W, H, p, ms) { settings(g, null, {}); staff(g, W, H, 60, 'Major', true, ms); pad(g, W, H, LEVELS[0], 0); } },
      { ms: 3600, cap: '…while the <b>Natural Minor</b> scale sounds darker, with lowered 3rd, 6th and 7th notes.', audio: play(60, 'Natural Minor'),
        draw(g, W, H, p, ms) { settings(g, null, {}); staff(g, W, H, 60, 'Natural Minor', true, ms); pad(g, W, H, LEVELS[0], 1); } },
      { ms: 4000, cap: 'A mystery scale. <b>Replay</b> (or Space) as often as you like, then click your answer or press its number key.', audio: play(57, 'Natural Minor'),
        draw(g, W, H) { settings(g, null, {}); staff(g, W, H, 57, 'Natural Minor', false); pad(g, W, H, LEVELS[0], -1); } },
      { ms: 3800, cap: 'It was <b>Natural Minor</b> (A minor). The notes are revealed on the staff. Press any key or click to move on.', audio: play(57, 'Natural Minor'),
        draw(g, W, H, p, ms) { settings(g, null, {}); staff(g, W, H, 57, 'Natural Minor', true, ms, 0.26, '#8fbf7f'); pad(g, W, H, LEVELS[0], 1, 'ok'); } },
      { ms: 5200, cap: '<b>Direction</b>: Ascending plays up only; <b>Both</b> plays up and back down.', audio: play(60, 'Major', true, 0.24),
        draw(g, W, H, p, ms) { settings(g, 'dir', { dir: 1 }); staff(g, W, H, 60, 'Major', true); pad(g, W, H, LEVELS[0], 0); } },
      { ms: 8000, cap: '<b>Difficulty</b>: Intermediate adds harmonic and melodic minor and the pentatonics. Advanced adds blues, the modes (like Dorian) and whole tone.',
        audio: Patch.seq(tour.map(s => ({ ms: 2000, patch: play(60, s, false, 0.2) }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 2000)), s = tour[i], lvl = i < 2 ? 1 : 2; settings(g, 'diff', { diff: lvl }); staff(g, W, H, 60, s, true, ms % 2000, 0.2); pad(g, W, H, lvl === 1 ? LEVELS[1] : ['Major', 'Natural Minor', 'Harmonic Minor', 'Major Pent.', 'Blues', 'Dorian'], (lvl === 1 ? LEVELS[1] : ['Major', 'Natural Minor', 'Harmonic Minor', 'Major Pent.', 'Blues', 'Dorian']).indexOf(s)); } },
      { ms: 6400, cap: '<b>Instrument</b>: Synthesizer, Grand Piano, Acoustic Guitar, Strings or Marimba. Or press <b>Load C3 Sample</b> to load your own recording of the note C3 and play the quiz on your own sound.', audio: play(62, 'Major'),
        draw(g, W, H, p, ms) { if (ms < 4500) UI.group(g, 14, 18, 'INSTRUMENT', ['Synthesizer', 'Grand Piano', 'Acoustic Guitar', 'Strings', 'Marimba'], Math.min(4, Math.floor(ms / 900)), true, acc); else UI.buttons(g, 14, 18, ['⤒ Load C3 Sample'], 0, 'INSTRUMENT', acc, ['⤒ Load C3 Sample']); staff(g, W, H, 62, 'Major', true, ms); pad(g, W, H, LEVELS[0], 0); } },
      { ms: 4000, cap: 'Ready? Start on <b>Beginner</b>, <b>Ascending</b>, and press <b>Play</b>.', audio: play(60, 'Major'),
        draw(g, W, H, p, ms) { settings(g, null, {}); staff(g, W, H, 60, 'Major', true, ms, 0.26, '#8fbf7f'); pad(g, W, H, LEVELS[0], 0, 'ok'); } },
    ];
  }

  K.define('scale-quiz', {
    title: 'Scale Quiz', sub: 'Hear a scale and name its type.',
    chips: ['Up to 13 scales', 'Ascending or both ways'], height: 270,
    hint: 'Demo uses a simple synth sound. Click a segment of the progress bar to jump to that part.',
    colors: ['#3f8f8a', '#70bab4'], steps,
  });
})();
