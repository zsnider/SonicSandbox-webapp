/* Interval Master — "How to play" demo (synthesized notes). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, grandStaff, keyboard, label } = K;
  const IV = { m2: 1, M2: 2, m3: 3, M3: 4, P4: 5, TT: 6, P5: 7, m6: 8, M6: 9, m7: 10, M7: 11, Oct: 12 };
  const NAME = { m2: 'minor 2nd', M2: 'Major 2nd', m3: 'minor 3rd', M3: 'Major 3rd', P4: 'Perfect 4th', TT: 'Tritone', P5: 'Perfect 5th', m6: 'minor 6th', M6: 'Major 6th', m7: 'minor 7th', M7: 'Major 7th', Oct: 'Octave' };
  const LEVELS = [['M2', 'P4', 'P5', 'Oct'], ['M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'Oct'], Object.keys(IV)];

  function steps(acc) {
    const pair = (root, k, down) => down ? [root + IV[k], root] : [root, root + IV[k]];
    const mel = (root, k, down, reps) => Patch.notes(Array.from({ length: reps || 2 }, (_, r) => pair(root, k, down).map((m, i) => ({ t: r * 1.9 + i * 0.6, m, d: 0.7 }))).flat());
    const har = (root, k, reps) => Patch.notes(Array.from({ length: reps || 2 }, (_, r) => ({ t: r * 1.6, m: pair(root, k), d: 1.2 })));
    const settings = (g, focus, s) => {
      let x = UI.group(g, 14, 18, 'DIFFICULTY', ['Beginner', 'Intermediate', 'Advanced'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
      x = UI.group(g, x, 18, 'PLAYBACK', ['Melodic', 'Harmonic'], s.play || 0, focus ? focus === 'play' : undefined, acc);
      UI.group(g, x, 18, 'DIRECTION', ['Ascending ↑', 'Descending ↓'], s.dir || 0, focus ? focus === 'dir' : (s.play === 1 ? false : undefined), acc);
    };
    const board = (g, W, H, root, k, show, opt) => {
      const o = opt || {}, sw = W * 0.56, top = 38, h = H - top - 74, ns = pair(root, k, o.down), col = o.color || '#ece6d3';
      UI.well(g, 14, top, sw - 14, h); UI.well(g, sw + 8, top, W - sw - 22, h);
      grandStaff(g, 24, top + 6, sw - 34, h - 12, show ? ns.map((m, i) => ({ m, x: o.harm ? 0.5 : 0.3 + i * 0.4, color: col })) : []);
      if (!show) label(g, '?', 14 + (sw - 14) / 2 + 20, top + h / 2, acc.a2, 26, 'center', '600');
      const hl = {}; if (show) ns.forEach(m => { hl[m] = o.color || acc.a2; });
      keyboard(g, sw + 18, top + 14, W - sw - 42, h - 28, 55, 79, hl);
      if (show) label(g, `${NAME[k]} · ${IV[k]} half steps`, sw + 8 + (W - sw - 22) / 2, top + h - 8, o.color || acc.a2, 10, 'center', '600');
    };
    const pad = (g, W, H, lvl, hi, st) => pads(g, W, H, LEVELS[lvl], hi, st, acc.a, acc.a2);
    const B = LEVELS[0];
    return [
      { ms: 4400, cap: 'Interval Master plays two notes. Your job: name the <b>interval</b>, the distance between them.', audio: mel(60, 'P5'),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 60, 'P5', false); pad(g, W, H, 0, -1); } },
      { ms: 8000, cap: 'On Beginner there are four: <b>Major 2nd</b>, <b>Perfect 4th</b>, <b>Perfect 5th</b> and the <b>Octave</b>. Here they are in turn.',
        audio: Patch.notes(B.map((k, i) => pair(60, k).map((m, j) => ({ t: i * 2 + j * 0.55, m, d: 0.7 }))).flat()),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 2000)); settings(g, null, {}); board(g, W, H, 60, B[i], true); pad(g, W, H, 0, i); } },
      { ms: 4400, cap: 'A mystery interval. Press <b>Replay</b> (or Space) to hear it again, then click your answer or press its number key.', audio: mel(62, 'P4', false, 2),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 62, 'P4', false); pad(g, W, H, 0, -1); } },
      { ms: 4000, cap: 'A <b>Perfect 4th</b>. The staff and keyboard reveal both notes. Press any key or click to move on.', audio: mel(62, 'P4', false, 1),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 62, 'P4', true, { color: '#8fbf7f' }); pad(g, W, H, 0, 1, 'ok'); } },
      { ms: 5400, cap: '<b>Playback</b>: Melodic plays the notes one after the other; <b>Harmonic</b> plays them together, which is harder.',
        audio: Patch.seq([{ ms: 2200, patch: mel(60, 'P5', false, 1) }, { ms: 3200, patch: har(60, 'P5', 2) }]),
        draw(g, W, H, p, ms) { const h = ms > 2200; settings(g, 'play', { play: h ? 1 : 0 }); board(g, W, H, 60, 'P5', true, { harm: h }); pad(g, W, H, 0, 2); } },
      { ms: 4600, cap: '<b>Direction</b> (melodic only): Ascending goes up from the first note, <b>Descending</b> comes down.', audio: mel(60, 'Oct', true, 2),
        draw(g, W, H) { settings(g, 'dir', { dir: 1 }); board(g, W, H, 60, 'Oct', true, { down: true }); pad(g, W, H, 0, 3); } },
      { ms: 7200, cap: '<b>Difficulty</b>: Intermediate adds the 3rds, 6ths and minor 7th. Advanced uses every interval up to the octave, including the tritone.',
        audio: Patch.notes(['m3', 'M3', 'M6', 'TT'].map((k, i) => pair(60, k).map((m, j) => ({ t: i * 1.8 + j * 0.5, m, d: 0.7 }))).flat()),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1800)), k = ['m3', 'M3', 'M6', 'TT'][i], lvl = i < 3 ? 1 : 2; settings(g, 'diff', { diff: lvl }); board(g, W, H, 60, k, true); pad(g, W, H, lvl, LEVELS[lvl].indexOf(k)); } },
      { ms: 5400, cap: '<b>Instrument</b>: Synthesizer, Grand Piano, Acoustic Guitar, Strings or Marimba. Switching it up trains your ear beyond one sound.', audio: mel(57, 'M2', false, 2),
        draw(g, W, H, p, ms) { UI.group(g, 14, 18, 'INSTRUMENT', ['Synthesizer', 'Grand Piano', 'Acoustic Guitar', 'Strings', 'Marimba'], Math.min(4, Math.floor(ms / 1100)), true, acc); board(g, W, H, 57, 'M2', true); pad(g, W, H, 0, 0); } },
      { ms: 4000, cap: 'Ready? Start on <b>Beginner</b>, <b>Melodic</b> and <b>Ascending</b>, then press <b>Play</b>.', audio: mel(60, 'Oct', false, 1),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 60, 'Oct', true, { color: '#8fbf7f' }); pad(g, W, H, 0, 3, 'ok'); } },
    ];
  }

  K.define('interval-master', {
    title: 'Interval Master', sub: 'Hear two notes and name the distance between them.',
    chips: ['Up to 12 intervals', 'Melodic or harmonic', 'Up or down'], height: 280,
    hint: 'Demo uses a simple synth sound. Click a segment of the progress bar to jump to that part.',
    colors: ['#4f9a72', '#7fc29c'], steps,
  });
})();
