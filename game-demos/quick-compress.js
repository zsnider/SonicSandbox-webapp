/* Quick Compress — "How to play" demo (pink-noise hits). Requires /demo-kit.js. */
(function () {
  'use strict';
  const K = window.DemoKit, { Patch, UI, hitsWave, tag, label, roundRect, rgba, check, GREY } = K;
  const TIERS = [
    ['Easy', { threshold: -30, ratio: 20, knee: 2, attack: 3, release: 50 }],
    ['Medium', { threshold: -24, ratio: 8, knee: 4, attack: 5, release: 80 }],
    ['Hard', { threshold: -18, ratio: 4, knee: 6, attack: 8, release: 120 }],
    ['Subtle', { threshold: -14, ratio: 2.5, knee: 8, attack: 12, release: 180 }],
  ];

  function steps(acc) {
    const S = TIERS[0][1];
    const tier = (g, i, focus) => UI.group(g, 14, 18, 'COMPRESSION', TIERS.map(t => `${t[0]} ${t[1].ratio}:1`), i, focus, acc);
    const strip = (g, W, H, s, c, ms, top) => hitsWave(g, 16, top || 44, W - 32, H - (top || 44) - 14, s, c, ms / 1000);
    const ab = (g, W, H, b, ms, hi) => {
      const y = H - 40; ['A', 'B'].forEach((n, i) => {
        const x = W / 2 - 110 + i * 120, on = (i === 1) === b, ok = hi && i === 1;
        g.fillStyle = ok ? rgba('#8fbf7f', 0.3) : on ? rgba(acc.a, 0.35) : 'rgba(236,230,211,0.04)'; g.strokeStyle = ok ? '#8fbf7f' : on ? acc.a2 : 'rgba(236,230,211,0.18)'; g.lineWidth = on || ok ? 2 : 1;
        roundRect(g, x, y - 20, 100, 40, 9); g.fill(); g.stroke(); label(g, n, x + 50, y, '#ece6d3', 18, 'center', '600'); if (ok) check(g, x + 86, y - 8, true);
      });
    };
    return [
      { ms: 4400, cap: 'Quick Compress plays two versions of a sound. These pink-noise hits are the <b>DRY</b> one: sharp peaks that die away fast.', audio: Patch.matched(S, 'dry'),
        draw(g, W, H, p, ms) { tier(g, 0); strip(g, W, H, null, GREY, ms); tag(g, 'DRY', W - 60, 18, GREY, true); } },
      { ms: 4800, cap: 'The other one is <b>compressed</b>: its peaks are squashed, so hits sound flatter and their tails hang on longer.', audio: Patch.matched(S, 'comp'),
        draw(g, W, H, p, ms) { tier(g, 0); strip(g, W, H, S, acc.a2, ms); tag(g, 'COMPRESSED', W - 106, 18, acc.a2, true); } },
      { ms: 6000, cap: 'Each round plays <b>A</b> and <b>B</b> at the same loudness. Flip between them with Space or D, then click the compressed one.', audio: Patch.matched(S, 'ab', 1500),
        draw(g, W, H, p, ms) { const b = Math.floor(ms / 1500) % 2 === 1; tier(g, 0); strip(g, W, H - 50, b ? S : null, b ? acc.a2 : GREY, ms); ab(g, W, H, b); } },
      { ms: 4000, cap: '<b>B</b> had the flatter hits, so B is compressed. The next round starts by itself.', audio: Patch.matched(S, 'comp'),
        draw(g, W, H, p, ms) { tier(g, 0); strip(g, W, H - 50, S, '#8fbf7f', ms); ab(g, W, H, true, ms, p > 0.15); } },
      { ms: 7600, cap: '<b>Compression</b> tier: Easy squashes hard (20:1). Medium, Hard and Subtle (2.5:1) squash less and less, so they’re harder to spot.',
        audio: Patch.seq(TIERS.map(t => ({ ms: 1900, patch: Patch.matched(t[1], 'comp') }))),
        draw(g, W, H, p, ms) { const i = Math.min(3, Math.floor(ms / 1900)); tier(g, i, true); strip(g, W, H, TIERS[i][1], acc.a2, ms); } },
      { ms: 4600, cap: 'After you answer, the <b>gain reduction</b> meter shows how hard the compressor was working.', audio: Patch.matched(S, 'comp'),
        draw(g, W, H, p, ms) { tier(g, 0); strip(g, W, H - 50, S, acc.a2, ms); const v = 0.35 + 0.45 * Math.abs(Math.sin(ms / 160)); label(g, 'GR', 16, H - 30, acc.a2, 10, 'left', '600'); g.fillStyle = 'rgba(236,230,211,0.08)'; roundRect(g, 40, H - 36, W - 120, 12, 6); g.fill(); g.fillStyle = acc.a2; roundRect(g, 40, H - 36, (W - 120) * v, 12, 6); g.fill(); label(g, `−${(v * 24).toFixed(1)} dB`, W - 70, H - 30, '#ece6d3', 11, 'left', '600'); } },
      UI.sourceStep(acc, { names: ['Pink', 'One-shots', 'Loops', 'Upload Folder'], audio: Patch.matched(S, 'comp'),
        cap: 'Compression is easiest to hear on punchy sounds. Try <b>One-shots</b> or <b>Loops</b>, or <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.' }),
      { ms: 4000, cap: 'Ready? Start on <b>Easy</b> and press <b>Play</b>.', audio: Patch.matched(S, 'ab', 1500),
        draw(g, W, H, p, ms) { const b = Math.floor(ms / 1500) % 2 === 1; tier(g, 0); strip(g, W, H - 50, b ? S : null, b ? acc.a2 : GREY, ms); ab(g, W, H, b); } },
    ];
  }

  K.define('quick-compress', {
    title: 'Quick Compress', sub: 'Two versions, same loudness. Pick the compressed one.',
    chips: ['4 tiers: 20:1 to 2.5:1', 'Loudness-matched A/B'], height: 250,
    colors: ['#7fae7a', '#a6cb9f'], steps,
  });
})();
