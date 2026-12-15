/* Staff Specialist — "How to play" demo (synthesized notes). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, grandStaff, keyboard, label } = K;
  const LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  function steps(acc) {
    const one = (m, reps) => Patch.notes(Array.from({ length: reps || 2 }, (_, r) => ({ t: r * 1.6, m, d: 1 })));
    const tri = (r, minor) => [r, r + (minor ? 3 : 4), r + 7];
    const chord = (ms, reps) => Patch.notes(Array.from({ length: reps || 2 }, (_, r) => ({ t: r * 1.8, m: ms, d: 1.3 })));
    const mode = (g, i, focus, filt) => { const x = UI.group(g, 14, 18, 'MODE', ['Notes', 'Chords'], i, focus, acc); if (i === 1) UI.group(g, x, 18, 'CHORD TYPE', ['Both', 'Majors Only', 'Minors Only'], filt || 0, filt != null ? true : undefined, acc); };
    const board = (g, W, H, ms, opt) => {
      const o = opt || {}, sw = W * 0.56, top = 38, h = H - top - 74, col = o.color || '#ece6d3';
      UI.well(g, 14, top, sw - 14, h); UI.well(g, sw + 8, top, W - sw - 22, h);
      grandStaff(g, 24, top + 6, sw - 34, h - 12, ms.map(m => ({ m, x: 0.5, color: col })));
      const hl = {}; if (o.reveal) ms.forEach(m => { hl[m] = o.color || acc.a2; });
      keyboard(g, sw + 18, top + 14, W - sw - 42, h - 28, 41, 79, hl);
      if (o.reveal && o.name) label(g, o.name, sw + 8 + (W - sw - 22) / 2, top + h - 8, o.color || acc.a2, 10, 'center', '600');
      if (!o.reveal) label(g, '?', sw + 8 + (W - sw - 22) / 2, top + h / 2, acc.a2, 24, 'center', '600');
    };
    const pad = (g, W, H, list, hi, st) => pads(g, W, H, list, hi, st, acc.a, acc.a2);
    return [
      { ms: 4400, cap: 'Staff Specialist teaches you to read music. In <b>Notes</b> mode, press <b>Play Note</b>: a note appears on the grand staff and plays.', audio: one(67),
        draw(g, W, H) { mode(g, 0); board(g, W, H, [67]); pad(g, W, H, LET, -1); } },
      { ms: 4400, cap: 'Read its position and click the note name (or press its number key). This one sits on the second line of the treble staff: <b>G</b>.', audio: one(67, 1),
        draw(g, W, H, p) { mode(g, 0); board(g, W, H, [67], { reveal: p > 0.3, name: 'G4 · second line, treble', color: p > 0.3 ? '#8fbf7f' : null }); pad(g, W, H, LET, 4, p > 0.3 ? 'ok' : null); } },
      { ms: 6600, cap: 'Notes appear on the <b>treble</b> and <b>bass</b> clefs, including ledger lines like middle C. After each answer, the keyboard shows where it is.',
        audio: Patch.notes([[60, 0], [48, 1.6], [76, 3.2], [43, 4.8]].map(([m, t]) => ({ t, m, d: 1.1 }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1600)), m = [60, 48, 76, 43][i], n = ['Middle C (C4) · ledger line', 'C3 · bass clef', 'E5 · top space, treble', 'G2 · bottom line, bass'][i]; mode(g, 0); board(g, W, H, [m], { reveal: true, name: n }); pad(g, W, H, LET, LET.indexOf(K.spell(m).name)); } },
      { ms: 5200, cap: 'Switch <b>Mode</b> to <b>Chords</b>: a triad appears and plays. Pick the chord from four choices.', audio: chord(tri(65)),
        draw(g, W, H) { mode(g, 1, true); board(g, W, H, tri(65)); pad(g, W, H, ['C major', 'F major', 'D minor', 'A minor'], -1); } },
      { ms: 4000, cap: 'It’s <b>F major</b>: F, A and C stacked on the lines.', audio: chord(tri(65), 1),
        draw(g, W, H, p) { mode(g, 1); board(g, W, H, tri(65), { reveal: true, name: 'F major · F A C', color: '#8fbf7f' }); pad(g, W, H, ['C major', 'F major', 'D minor', 'A minor'], 1, 'ok'); } },
      { ms: 5600, cap: 'Use <b>Chord Type</b> to practise <b>Majors Only</b>, <b>Minors Only</b>, or both mixed together.',
        audio: Patch.seq([{ ms: 2800, patch: chord(tri(62, true), 1) }, { ms: 2800, patch: chord(tri(57, true), 1) }]),
        draw(g, W, H, p, ms) { const r = ms < 2800 ? 62 : 57; mode(g, 1, false, 2); board(g, W, H, tri(r, true), { reveal: true, name: ms < 2800 ? 'D minor · D F A' : 'A minor · A C E' }); pad(g, W, H, ['D minor', 'A minor', 'E minor', 'G minor'], ms < 2800 ? 0 : 1); } },
      { ms: 6800, cap: '<b>Instrument</b>: Synthesizer, Grand Piano, Acoustic Guitar, Strings or Marimba. Press <b>Replay</b> any time to hear it again. Or press <b>Load C3 Sample</b> to load your own recording of the note C3 and play the quiz on your own sound.', audio: one(64, 3),
        draw(g, W, H, p, ms) { if (ms < 4800) UI.group(g, 14, 18, 'INSTRUMENT', ['Synthesizer', 'Grand Piano', 'Acoustic Guitar', 'Strings', 'Marimba'], Math.min(4, Math.floor(ms / 960)), true, acc); else UI.buttons(g, 14, 18, ['⤒ Load C3 Sample'], 0, 'INSTRUMENT', acc, ['⤒ Load C3 Sample']); board(g, W, H, [64]); pad(g, W, H, LET, -1); } },
      { ms: 4000, cap: 'Ready? Start in <b>Notes</b> mode and press <b>Play Note</b>.', audio: one(72, 1),
        draw(g, W, H) { mode(g, 0); board(g, W, H, [72], { reveal: true, name: 'C5 · third space, treble', color: '#8fbf7f' }); pad(g, W, H, LET, 0, 'ok'); } },
    ];
  }

  K.define('staff-specialist', {
    title: 'Staff Specialist', sub: 'Read notes and chords on the grand staff.',
    chips: ['Notes or chords', 'Treble and bass clef'], height: 280,
    hint: 'Demo uses a simple synth sound. Click a segment of the progress bar to jump to that part.',
    colors: ['#38bdf8', '#7dd3fc'], steps,
  });
})();
