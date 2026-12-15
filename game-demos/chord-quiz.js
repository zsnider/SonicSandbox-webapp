/* Chord Quiz — "How to play" demo (synthesized notes). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, grandStaff, keyboard, tag, label, rgba } = K;
  const CH = { Major: [0, 4, 7], Minor: [0, 3, 7], 'Dom 7': [0, 4, 7, 10], 'Maj 7': [0, 4, 7, 11], 'Min 7': [0, 3, 7, 10], Dim: [0, 3, 6], Aug: [0, 4, 8], Sus2: [0, 2, 7], Sus4: [0, 5, 7] };
  const LEVELS = [['Major', 'Minor'], ['Major', 'Minor', 'Dom 7', 'Maj 7', 'Min 7'], Object.keys(CH)];
  const FLATS = { Minor: true, 'Min 7': true, 'Dom 7': true, Dim: true };

  function steps(acc) {
    const notes = (root, q) => CH[q].map(i => root + i);
    const block = (root, q, reps) => Patch.notes(Array.from({ length: reps || 2 }, (_, r) => ({ t: r * 1.8, m: notes(root, q), d: 1.4 })));
    const arp = (root, q, gap) => Patch.notes(notes(root, q).map((m, i) => ({ t: i * (gap || 0.32), m, d: 1.2 })));
    const settings = (g, focus, s) => {
      const x = UI.group(g, 14, 18, 'DIFFICULTY', ['Beginner', 'Intermediate', 'Advanced'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
      UI.group(g, x, 18, 'VOICING', ['Harmonic', 'Arpeggio ↑'], s.voice || 0, focus ? focus === 'voice' : undefined, acc);
    };
    // Staff on the left, keyboard on the right. show: reveal the notes
    const board = (g, W, H, root, q, show, color) => {
      const sw = W * 0.56, top = 38, h = H - top - 74;
      UI.well(g, 14, top, sw - 14, h); UI.well(g, sw + 8, top, W - sw - 22, h);
      const ms = show ? notes(root, q).map(m => ({ m, x: 0.5, color: color || '#ece6d3', flats: FLATS[q] })) : [];
      grandStaff(g, 24, top + 6, sw - 34, h - 12, ms);
      if (!show) label(g, '?', 14 + (sw - 14) / 2 + 20, top + h / 2, acc.a2, 26, 'center', '600');
      const hl = {}; if (show) notes(root, q).forEach(m => { hl[m] = color || acc.a2; });
      keyboard(g, sw + 18, top + 14, W - sw - 42, h - 28, 48, 72, hl);
      if (show) label(g, `${K.spell(root, FLATS[q]).name} ${q}`, sw + 8 + (W - sw - 22) / 2, top + h - 8, color || acc.a2, 10, 'center', '600');
    };
    const pad = (g, W, H, level, hi, st) => pads(g, W, H, LEVELS[level], hi, st, acc.a, acc.a2);
    const tour = ['Dom 7', 'Maj 7', 'Min 7', 'Dim', 'Aug', 'Sus2', 'Sus4'];
    return [
      { ms: 4400, cap: 'Chord Quiz plays a chord in a random key. Your job: name its <b>quality</b>.', audio: block(60, 'Major'),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 60, 'Major', false); pad(g, W, H, 0, -1); } },
      { ms: 4000, cap: '<b>Major</b> chords sound bright and settled…', audio: block(60, 'Major'),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 60, 'Major', true); pad(g, W, H, 0, 0); } },
      { ms: 4000, cap: '…while <b>minor</b> chords sound darker and more serious. The only difference is the middle note, one half step lower.', audio: block(60, 'Minor'),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 60, 'Minor', true); pad(g, W, H, 0, 1); } },
      { ms: 4400, cap: 'A mystery chord. Press <b>Replay</b> (or Space) to hear it again, then click your answer or press its number key.', audio: block(57, 'Minor', 3),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 57, 'Minor', false); pad(g, W, H, 0, -1); UI.buttons(g, W - 200, 18, ['▶ Play', '↻ Replay'], 1, null, acc); } },
      { ms: 4200, cap: 'It was <b>minor</b>. The grand staff and keyboard reveal the notes. Press any key or click to move on.', audio: block(57, 'Minor', 1),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 57, 'Minor', true, '#8fbf7f'); pad(g, W, H, 0, 1, 'ok'); } },
      { ms: 8400, cap: '<b>Difficulty</b> adds chord types: Intermediate adds three 7th chords, and Advanced adds diminished, augmented and suspended chords.',
        audio: Patch.notes(tour.map((q, i) => ({ t: i * 1.2, m: notes(60, q), d: 1 }))),
        draw(g, W, H, p, ms) { const i = Math.min(6, Math.floor(ms / 1200)), q = tour[i], lvl = i < 3 ? 1 : 2; settings(g, 'diff', { diff: lvl }); board(g, W, H, 60, q, true); pad(g, W, H, lvl, LEVELS[lvl].indexOf(q)); } },
      { ms: 5600, cap: '<b>Voicing</b>: Harmonic plays all the notes together; <b>Arpeggio</b> plays them one at a time, low to high, which makes each note easier to pick out.',
        audio: Patch.seq([{ ms: 2200, patch: Patch.notes([{ t: 0, m: notes(60, 'Maj 7'), d: 1.6 }]) }, { ms: 3400, patch: arp(60, 'Maj 7') }]),
        draw(g, W, H, p, ms) { settings(g, 'voice', { voice: ms < 2200 ? 0 : 1, diff: 1 }); board(g, W, H, 60, 'Maj 7', true); pad(g, W, H, 1, 3); } },
      { ms: 7600, cap: '<b>Instrument</b>: Synthesizer, Grand Piano, Acoustic Guitar, Strings or Marimba. Hearing chords on different instruments makes your ear more flexible. Or press <b>Load C3 Sample</b> to load your own recording of the note C3 and play the quiz on your own sound.', audio: block(65, 'Major', 3),
        draw(g, W, H, p, ms) { if (ms < 5400) UI.group(g, 14, 18, 'INSTRUMENT', ['Synthesizer', 'Grand Piano', 'Acoustic Guitar', 'Strings', 'Marimba'], Math.min(4, Math.floor(ms / 1080)), true, acc); else UI.buttons(g, 14, 18, ['⤒ Load C3 Sample'], 0, 'INSTRUMENT', acc, ['⤒ Load C3 Sample']); board(g, W, H, 65, 'Major', true); pad(g, W, H, 0, 0); } },
      { ms: 4000, cap: 'Ready? Start on <b>Beginner</b> with <b>Harmonic</b> voicing and press <b>Play Chord</b>.', audio: block(60, 'Major', 1),
        draw(g, W, H) { settings(g, null, {}); board(g, W, H, 60, 'Major', true, '#8fbf7f'); pad(g, W, H, 0, 0, 'ok'); } },
    ];
  }

  K.define('chord-quiz', {
    title: 'Chord Quiz', sub: 'Hear a chord and name its quality.',
    chips: ['Up to 9 chord types', 'Harmonic or arpeggio', '5 instruments'], height: 280,
    hint: 'Demo uses a simple synth sound. Click a segment of the progress bar to jump to that part.',
    colors: ['#e07b62', '#eca08b'], steps,
  });
})();
