/*
 * Freq Quiz — full "How to play" demo (pink noise).
 * Opened from the game's How to play section: DemoKit.open(SSDemos['freq-quiz'])
 * Requires /demo-kit.js.
 */
(function () {
  'use strict';
  const { Patch, eqGrid, eqCurve, tag, label, roundRect, rgba, ease, check, TGT, GREY } = window.DemoKit;

  const ACC = '#4fa3a5', ACC2 = '#7fc6c4', OK = '#8fbf7f';
  const F = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const L = ['63', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
  const bump = (f, gain) => [{ type: 'peaking', freq: f, gain: gain == null ? 12 : gain, Q: 1.4 }];
  const live = fn => Patch.eqLive(t => ({ type: 'peaking', Q: 1.4, ...fn(t) }));

  // ── Mini game UI ──────────────────────────────────────────────────────
  // A labelled group of pills, e.g. GAIN [±12] [±9] … ; returns the x after it
  function group(g, x, y, name, items, active, focus) {
    g.save(); g.globalAlpha = focus === false ? 0.35 : 1;
    label(g, name, x, y, focus ? ACC2 : 'rgba(236,230,211,0.45)', 9, 'left', '600');
    g.font = "600 10px 'DM Mono', monospace";
    let cx = x + g.measureText(name).width + 8;
    items.forEach((t, i) => {
      const w = g.measureText(t).width + 14, on = Array.isArray(active) ? active.includes(i) : i === active;
      g.fillStyle = on ? rgba(ACC, focus ? 0.45 : 0.25) : 'rgba(236,230,211,0.04)';
      g.strokeStyle = on ? (focus ? ACC2 : rgba(ACC2, 0.5)) : 'rgba(236,230,211,0.14)'; g.lineWidth = on && focus ? 1.5 : 1;
      roundRect(g, cx, y - 10, w, 20, 10); g.fill(); g.stroke();
      label(g, t, cx + w / 2, y, on ? '#ece6d3' : 'rgba(236,230,211,0.5)', 10, 'center', '600');
      cx += w + 4;
    });
    g.restore();
    return cx + 10;
  }
  // The controls row at the top. `focus` names the group being explained.
  function controls(g, W, s) {
    const f = s.focus;
    let x = 14;
    x = group(g, x, 18, 'GAIN', ['±12', '±9', '±6', '±4', '±3', '±2'], s.gain == null ? 0 : s.gain, f ? f === 'gain' : undefined);
    group(g, x, 18, 'DIRECTION', ['Both', 'Boost', 'Cut'], s.dir == null ? 1 : s.dir, f ? f === 'dir' : undefined);
  }
  // Analyzer well. bands = curve to show, or null for the hidden "?" state
  function analyzer(g, W, H, bands, color) {
    const x = 14, y = 36, w = W - 28, h = H - 36 - 66;
    g.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(g, x, y, w, h, 8); g.fill();
    eqGrid(g, x + 4, y + 2, w - 8, h - 4);
    if (bands) eqCurve(g, x + 4, y + 2, w - 8, h - 4, bands, color || ACC2);
    else label(g, '?', x + w / 2, y + h / 2, ACC2, 28, 'center', '600');
  }
  // The 9 band pads. active = indexes switched on; hi = highlighted pad; ok = mark it correct
  function padRow(g, W, H, opt) {
    const o = opt || {}, act = o.active || F.map((_, i) => i), n = F.length, gap = 6;
    const pw = (W - 28 - gap * (n - 1)) / n, y = H - 56;
    F.forEach((f, i) => {
      const x = 14 + i * (pw + gap), on = act.includes(i), hi = i === o.hi, ok = hi && o.ok;
      g.save(); g.globalAlpha = on ? 1 : 0.22;
      g.fillStyle = hi ? rgba(ok ? OK : ACC, 0.3) : 'rgba(236,230,211,0.04)';
      g.strokeStyle = hi ? (ok ? OK : ACC2) : 'rgba(236,230,211,0.18)'; g.lineWidth = hi ? 2 : 1;
      roundRect(g, x, y, pw, 42, 7); g.fill(); g.stroke();
      label(g, L[i], x + pw / 2, y + 17, hi ? '#ece6d3' : 'rgba(236,230,211,0.7)', 13, 'center', '600');
      label(g, String(i + 1), x + pw / 2, y + 33, 'rgba(236,230,211,0.35)', 9, 'center');
      g.restore();
      if (ok) check(g, x + pw - 10, y + 10, true);
    });
  }
  // Generic row of buttons (transport, source). hi = index highlighted
  function buttons(g, W, y, items, hi, name) {
    g.font = "600 12px 'DM Sans', sans-serif";
    let x = 14;
    if (name) { label(g, name, x, y, ACC2, 9, 'left', '600'); x += g.measureText(name).width + 4; }
    items.forEach((t, i) => {
      g.font = "600 12px 'DM Sans', sans-serif";
      const w = g.measureText(t).width + 26, on = i === hi;
      g.fillStyle = on ? rgba(ACC, 0.35) : 'rgba(236,230,211,0.04)';
      g.strokeStyle = on ? ACC2 : 'rgba(236,230,211,0.16)'; g.lineWidth = on ? 1.5 : 1;
      if (t === 'Upload Folder') g.setLineDash([4, 3]);
      roundRect(g, x, y - 15, w, 30, 8); g.fill(); g.stroke(); g.setLineDash([]);
      g.fillStyle = on ? '#ece6d3' : 'rgba(236,230,211,0.6)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 2, y);
      x += w + 8;
    });
  }

  const EASY = [1, 4, 7];               // 125, 1k, 8k
  const GAINS = [12, 9, 6, 4, 3, 2];

  function steps() {
    return [
      { ms: 4200, cap: 'Freq Quiz plays a sound with <b>one frequency band boosted</b>. Your job: name the band.', audio: Patch.eq(bump(1000)),
        draw(g, W, H) { controls(g, W, {}); analyzer(g, W, H, null); padRow(g, W, H); } },
      { ms: 5200, cap: 'Flip between <b>FILTERED</b> and <b>DRY</b> (Space or D) to hear exactly what the boost adds.', audio: Patch.abToggle(bump(1000), 1300),
        draw(g, W, H, p, ms) { const on = Math.floor(ms / 1300) % 2 === 0; controls(g, W, {}); analyzer(g, W, H, null); const w = tag(g, 'FILTERED', W - 150, 50, ACC2, on); tag(g, 'DRY', W - 144 + w, 50, GREY, !on); padRow(g, W, H); } },
      { ms: 4200, cap: 'Click the band you hear, or press its <b>number key</b>. Here it’s <b>1k</b>, and the analyzer reveals the answer.', audio: Patch.eq(bump(1000)),
        draw(g, W, H, p) { controls(g, W, {}); analyzer(g, W, H, p > 0.15 ? bump(1000) : null, OK); padRow(g, W, H, { hi: 4, ok: p > 0.15 }); } },
      { ms: 6600, cap: '<b>Start easy</b>: switch bands off under <b>Active Bands</b>. With only 125, 1k and 8k on, there are just three choices.',
        audio: live(t => ({ freq: F[EASY[Math.min(2, Math.floor(t / 2.2))]], gain: 12 })),
        draw(g, W, H, p, ms) { const k = EASY[Math.min(2, Math.floor(ms / 2200))]; controls(g, W, {}); tag(g, 'ACTIVE BANDS: 125 · 1k · 8k', 22, 50, ACC2, true); analyzer(g, W, H, bump(F[k])); padRow(g, W, H, { active: EASY, hi: k }); } },
      { ms: 6600, cap: '<b>Gain</b> sets how big the change is: from ±12 dB (Easy) down to ±2 dB (Expert). Smaller is harder.',
        audio: live(t => ({ freq: 2000, gain: GAINS[Math.min(5, Math.floor(t / 1.1))] })),
        draw(g, W, H, p, ms) { const i = Math.min(5, Math.floor(ms / 1100)); controls(g, W, { focus: 'gain', gain: i }); analyzer(g, W, H, bump(2000, GAINS[i])); tag(g, `+${GAINS[i]} dB`, W - 80, 50, ACC2, true); padRow(g, W, H, { hi: 5 }); } },
      { ms: 6200, cap: '<b>Direction</b>: Boost Only, Cut Only or Both. Cuts are trickier: listen for what’s <b>missing</b>.',
        audio: live(t => ({ freq: 500, gain: Math.floor(t / 1.55) % 2 === 0 ? 12 : -12 })),
        draw(g, W, H, p, ms) { const cut = Math.floor(ms / 1550) % 2 === 1; controls(g, W, { focus: 'dir', dir: cut ? 2 : 1 }); analyzer(g, W, H, bump(500, cut ? -12 : 12)); tag(g, cut ? '↓ CUT' : '↑ BOOST', W - 86, 50, ACC2, true); padRow(g, W, H, { hi: 3 }); } },
      { ms: 5200, cap: 'Stuck? <b>Skip</b> shows the answer and moves on. <b>P</b> pauses, <b>F</b> restarts the clip. Score, streak and accuracy are tracked at the top.', audio: Patch.eq(bump(4000)),
        draw(g, W, H, p, ms) { buttons(g, W, 26, ['▶ Play', '❚❚ Pause', '↻ Restart', 'Skip →'], ms > 1500 ? 3 : 0, 'TRANSPORT'); analyzer(g, W, H, ms > 2600 ? bump(4000) : null, OK); padRow(g, W, H, { hi: ms > 2600 ? 6 : -1, ok: ms > 2600 }); } },
      { ms: 7200, cap: 'Pink noise is the easiest to hear. For real music, switch <b>Source</b> to <b>One-Shots</b> or <b>Loops</b>, or choose <b>Upload Folder</b> to train on tracks from your own computer. They never leave your device.', audio: Patch.eq(bump(250)),
        draw(g, W, H, p, ms) { const i = [0, 1, 2, 3][Math.min(3, Math.floor(ms / 1800))]; buttons(g, W, 26, ['Pink', 'One-Shots', 'Loops', 'Upload Folder'], i, 'SOURCE');
          const x = 14, y = 52, w = W - 28, h = H - 52 - 14; g.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(g, x, y, w, h, 8); g.fill();
          if (i === 3) { // a folder of tracks
            g.fillStyle = rgba(ACC, 0.35); g.strokeStyle = ACC2; g.lineWidth = 1.5; roundRect(g, x + w / 2 - 60, y + 26, 46, 10, 3); g.fill(); roundRect(g, x + w / 2 - 60, y + 32, 120, 70, 6); g.fill(); g.stroke();
            ['kick-loop.wav', 'my-mix-v3.mp3', 'vocal-take.wav'].forEach((n, k) => label(g, '♪ ' + n, x + w / 2 + 76, y + 44 + k * 20, 'rgba(236,230,211,0.75)', 11));
          } else {
            const names = ['Pink noise: every frequency, evenly', 'One-shots: single drum and synth hits', 'Loops: short music loops, a new one each round'];
            label(g, names[i], x + w / 2, y + h / 2, 'rgba(236,230,211,0.75)', 12, 'center');
          } } },
      { ms: 6800, cap: 'Ready? Close this, set <b>Boost Only</b> at <b>±12 dB</b> with a few bands on, and press <b>Play</b>. Or switch <b>Mode</b> to <b>Dynamic</b>: settings lock and get harder as you get more right.', audio: Patch.eq(bump(8000)),
        draw(g, W, H) { controls(g, W, { gain: 0, dir: 1 }); tag(g, 'ACTIVE BANDS: 125 · 1k · 8k', 22, 50, ACC2, true); analyzer(g, W, H, bump(8000), TGT); padRow(g, W, H, { active: EASY, hi: 7, ok: true }); } },
    ];
  }

  window.SSDemos = window.SSDemos || {};
  window.SSDemos['freq-quiz'] = {
    title: 'Freq Quiz',
    sub: 'Name the boosted or cut frequency band.',
    accent: ACC, accent2: ACC2,
    chips: ['9 bands, 63 Hz to 16 kHz', 'Gain ±12 to ±2 dB', 'Boost / Cut / Both'],
    height: 260,
    steps,
  };
})();
