/* Progression Detection — "How to play" demo (synthesized notes). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, pads, keyboard, label, roundRect, rgba } = K;
  // Close voicings in C major / A minor, with a low root
  const V = {
    I: [48, 60, 64, 67], ii: [50, 62, 65, 69], IV: [53, 60, 65, 69], V: [55, 59, 62, 67], vi: [57, 60, 64, 69],
    i: [45, 57, 60, 64], VII: [43, 55, 59, 62], VI: [41, 57, 60, 65], III: [48, 55, 60, 64],
  };
  const NAMES = { I: 'C', ii: 'Dm', IV: 'F', V: 'G', vi: 'Am', i: 'Am', VII: 'G', VI: 'F', III: 'C' };
  const P = s => s.split(' ');
  const LEVELS = [
    ['I IV V I', 'I V vi IV', 'I vi IV V', 'vi IV I V'],
    ['I IV V I', 'I V vi IV', 'I vi IV V', 'vi IV I V', 'I ii V I', 'I IV vi V'],
    ['I IV V I', 'I V vi IV', 'I vi IV V', 'vi IV I V', 'I ii V I', 'I IV vi V', 'i VII VI VII', 'i VI III VII'],
  ];
  const lab = s => s.split(' ').join('–');

  function steps(acc) {
    const DUR = 0.9;
    const prog = (s, arp, reps) => Patch.notes(Array.from({ length: reps || 1 }, (_, r) => P(s).map((c, i) => arp
      ? V[c].map((m, j) => ({ t: r * 4.2 + i * DUR + j * 0.16, m, d: DUR }))
      : [{ t: r * 4.2 + i * DUR, m: V[c], d: DUR - 0.05 }]).flat()).flat());
    const settings = (g, focus, s) => {
      const x = UI.group(g, 14, 18, 'DIFFICULTY', ['Beginner', 'Intermediate', 'Advanced'], s.diff || 0, focus ? focus === 'diff' : undefined, acc);
      UI.group(g, x, 18, 'VOICING', ['Harmonic', 'Arpeggio ↑'], s.voice || 0, focus ? focus === 'voice' : undefined, acc);
    };
    // Four chord boxes; the one playing now lights up. show = reveal numerals and names
    const row = (g, W, H, s, ms, show, color) => {
      const cs = P(s), top = 42, h = H - top - 76, bw = (W - 28 - 3 * 10) / 4, now = ms == null ? -1 : Math.floor((ms / 1000) % 4.2 / DUR);
      cs.forEach((c, i) => {
        const x = 14 + i * (bw + 10), on = i === now;
        g.fillStyle = on ? rgba(acc.a, 0.3) : 'rgba(0,0,0,0.3)'; g.strokeStyle = on ? acc.a2 : 'rgba(236,230,211,0.14)'; g.lineWidth = on ? 2 : 1;
        roundRect(g, x, top, bw, h * 0.52, 8); g.fill(); g.stroke();
        label(g, show ? c : '?', x + bw / 2, top + h * 0.2, show ? (color || '#ece6d3') : acc.a2, 22, 'center', '600');
        if (show) label(g, NAMES[c], x + bw / 2, top + h * 0.4, 'rgba(236,230,211,0.55)', 11, 'center');
      });
      const hl = {}; if (now >= 0 && now < 4) V[cs[now]].forEach(m => { hl[m] = acc.a2; });
      keyboard(g, 14, top + h * 0.6, W - 28, h * 0.4, 41, 72, hl);
    };
    const pad = (g, W, H, lvl, hi, st) => pads(g, W, H, LEVELS[lvl].map(lab), hi, st, acc.a, acc.a2);
    return [
      { ms: 4400, cap: 'Progression Detection plays four chords. Your job: name the <b>progression</b> in Roman numerals.', audio: prog('I V vi IV'),
        draw(g, W, H, p, ms) { settings(g, null, {}); row(g, W, H, 'I V vi IV', ms, false); pad(g, W, H, 0, -1); } },
      { ms: 4400, cap: 'Roman numerals name each chord by its step in the key: <b>I</b> is home, <b>IV</b> and <b>V</b> pull away, and <b>vi</b> (lower case) is minor.', audio: prog('I IV V vi'),
        draw(g, W, H, p, ms) { settings(g, null, {}); row(g, W, H, 'I IV V vi', ms, true); pad(g, W, H, 0, -1); } },
      { ms: 4800, cap: 'A mystery progression. <b>Replay</b> to hear it again, or <b>Pause</b> to stop part-way. Then click your answer or press its number key.', audio: prog('I IV V I'),
        draw(g, W, H, p, ms) { UI.buttons(g, 14, 18, ['▶ Play', '↻ Replay', '❚❚ Pause'], 1, null, acc); row(g, W, H, 'I IV V I', ms, false); pad(g, W, H, 0, -1); } },
      { ms: 4400, cap: 'It was <b>I–IV–V–I</b>, the classic. The chords are revealed. Press any key or click to move on.', audio: prog('I IV V I'),
        draw(g, W, H, p, ms) { settings(g, null, {}); row(g, W, H, 'I IV V I', ms, true, '#8fbf7f'); pad(g, W, H, 0, 0, 'ok'); } },
      { ms: 8400, cap: '<b>Difficulty</b>: Intermediate adds I–ii–V–I and I–IV–vi–V. Advanced adds minor-key progressions like <b>i–VII–VI–VII</b>.',
        audio: Patch.seq([{ ms: 4200, patch: prog('I ii V I') }, { ms: 4200, patch: prog('i VII VI VII') }]),
        draw(g, W, H, p, ms) { const adv = ms > 4200, s = adv ? 'i VII VI VII' : 'I ii V I', lvl = adv ? 2 : 1; settings(g, 'diff', { diff: lvl }); row(g, W, H, s, ms % 4200, true); pad(g, W, H, lvl, LEVELS[lvl].indexOf(s)); } },
      { ms: 4400, cap: '<b>Voicing</b>: Harmonic plays each chord as a block; <b>Arpeggio</b> rolls up through its notes.', audio: prog('I vi IV V', true),
        draw(g, W, H, p, ms) { settings(g, 'voice', { voice: 1 }); row(g, W, H, 'I vi IV V', ms, true); pad(g, W, H, 0, 2); } },
      { ms: 4400, cap: '<b>Instrument</b>: Synthesizer, Grand Piano, Acoustic Guitar, Strings or Marimba.', audio: prog('vi IV I V'),
        draw(g, W, H, p, ms) { UI.group(g, 14, 18, 'INSTRUMENT', ['Synthesizer', 'Grand Piano', 'Acoustic Guitar', 'Strings', 'Marimba'], Math.min(4, Math.floor(ms / 900)), true, acc); row(g, W, H, 'vi IV I V', ms, true); pad(g, W, H, 0, 3); } },
      { ms: 4400, cap: 'Ready? Start on <b>Beginner</b> with <b>Harmonic</b> voicing and press <b>Play</b>.', audio: prog('I V vi IV'),
        draw(g, W, H, p, ms) { settings(g, null, {}); row(g, W, H, 'I V vi IV', ms, true, '#8fbf7f'); pad(g, W, H, 0, 1, 'ok'); } },
    ];
  }

  K.define('progression-detection', {
    title: 'Progression Detection', sub: 'Hear four chords and name the progression.',
    chips: ['Up to 8 progressions', 'Major and minor keys', 'Harmonic or arpeggio'], height: 280,
    hint: 'Demo uses a simple synth sound. Click a segment of the progress bar to jump to that part.',
    colors: ['#e07b62', '#eca08b'], steps,
  });
})();
