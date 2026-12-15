// share.js — SonicSandbox score cards, battle result cards and battle invites.
//
// Include on game pages AFTER supabase-client.js:
//   <script src="/share.js" defer></script>
//
// What it does
//   • Counts rounds as they're played (listens for the 'ss:round' event that
//     SonicSandbox.saveScore() dispatches, signed in or not).
//   • After the first round, shows a small share button in the bottom-right corner.
//   • After 5 rounds (once per game per visit), a quiet prompt offers a score card.
//   • When a battle ends, adds "Share result" to the result screen.
//   • Exposes window.SonicShare.openInvite({ code, game }) for the battle lobby.
//
// Images are drawn on a <canvas> (1080×1350, works for Instagram, TikTok,
// WhatsApp and stories). Instagram, TikTok and YouTube have no "share a link"
// web address, so on phones we use the system share sheet (with the image
// attached); on desktop we offer "Save image".
(function () {
  'use strict';
  if (window.SonicShare) return;

  const SITE = 'https://sonicsandbox.app';
  const NUDGE_AFTER = 5;

  const GAMES = {
    'eq-match': 'EQ Match', 'freq-quiz': 'Freq Quiz', 'freq-hunter': 'Freq Hunter',
    'quick-eq': 'QuickEQ', 'compressor': 'Compressor', 'quick-compress': 'Quick Compress',
    'level-logic': 'Level Logic', 'reverb-master': 'Reverb Master', 'delay-master': 'Delay Master',
    'distortion-master': 'Distortion Master', 'spatial-specialist': 'Spatial Specialist',
    'signal-chain-architect': 'Signal Chain Architect', 'interval-master': 'Interval Master',
    'chord-quiz': 'Chord Quiz', 'progression-detection': 'Progression Detection',
    'scale-quiz': 'Scale Quiz', 'scale-sight': 'Scale Sight', 'staff-specialist': 'Staff Specialist',
  };
  const SKILL = {
    'eq-match': 'EQ ear training', 'freq-quiz': 'frequency ear training', 'freq-hunter': 'frequency ear training',
    'quick-eq': 'EQ ear training', 'compressor': 'compression ear training', 'quick-compress': 'compression ear training',
    'level-logic': 'gain ear training', 'reverb-master': 'reverb ear training', 'delay-master': 'delay ear training',
    'distortion-master': 'saturation ear training', 'spatial-specialist': 'stereo ear training',
    'signal-chain-architect': 'signal chain ear training', 'interval-master': 'interval ear training',
    'chord-quiz': 'chord ear training', 'progression-detection': 'chord progression ear training',
    'scale-quiz': 'scale ear training', 'scale-sight': 'sight-reading', 'staff-specialist': 'sight-reading',
  };

  const params = new URLSearchParams(location.search);
  const inBattle = params.has('battle') || params.has('bot');
  const pageGame = location.pathname.split('/').filter(Boolean)[0] || '';

  // ── Session tally (this page visit) ───────────────────────────────────────
  const tally = { game: GAMES[pageGame] ? pageGame : null, rounds: 0, correct: 0, scoreSum: 0, scored: 0, streak: 0, best: 0 };

  document.addEventListener('ss:round', e => {
    if (inBattle) return;
    const d = e.detail || {};
    if (d.game && GAMES[d.game]) tally.game = d.game;
    tally.rounds++;
    if (d.correct) { tally.correct++; tally.streak++; tally.best = Math.max(tally.best, tally.streak); }
    else tally.streak = 0;
    if (typeof d.roundScore === 'number' && isFinite(d.roundScore)) { tally.scoreSum += d.roundScore; tally.scored++; }
    showCornerButton();
    if (tally.rounds === NUDGE_AFTER) maybeNudge();
  });

  // ── Styles ────────────────────────────────────────────────────────────────
  const css = `
  .ssh-corner{position:fixed;right:16px;bottom:16px;z-index:90;width:38px;height:38px;border-radius:50%;
    display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--muted,#8f998b);
    background:rgba(16,21,17,.72);border:1px solid var(--border2,rgba(236,230,211,.22));
    backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;transform:translateY(6px);
    transition:opacity .35s ease,transform .35s ease,color .15s,border-color .15s;pointer-events:none}
  .ssh-corner.on{opacity:.8;transform:none;pointer-events:auto}
  .ssh-corner:hover{opacity:1;color:var(--text,#ece6d3);border-color:var(--accent,#e3a83f)}
  .ssh-corner svg{width:16px;height:16px}
  .ssh-tip{position:absolute;right:46px;white-space:nowrap;font:500 11px 'DM Sans',sans-serif;color:var(--text,#ece6d3);
    background:rgba(16,21,17,.92);border:1px solid var(--border,rgba(236,230,211,.1));padding:5px 9px;border-radius:7px;
    opacity:0;transform:translateX(4px);transition:all .15s;pointer-events:none}
  .ssh-corner:hover .ssh-tip{opacity:1;transform:none}
  .ssh-nudge{position:fixed;right:16px;bottom:64px;z-index:91;width:260px;padding:14px 16px;border-radius:12px;
    background:rgba(22,29,24,.96);border:1px solid var(--border2,rgba(236,230,211,.22));box-shadow:0 10px 30px rgba(0,0,0,.35);
    font-family:'DM Sans',sans-serif;color:var(--text,#ece6d3);opacity:0;transform:translateY(8px);transition:all .35s ease;pointer-events:none}
  .ssh-nudge.on{opacity:1;transform:none;pointer-events:auto}
  .ssh-nudge .k{font:500 10px 'DM Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#8f998b)}
  .ssh-nudge .t{font-size:13.5px;margin:6px 0 12px;line-height:1.45}
  .ssh-nudge .row{display:flex;gap:8px}
  .ssh-btn{font:500 12px 'DM Sans',sans-serif;border-radius:8px;padding:7px 12px;cursor:pointer;border:1px solid var(--border2,rgba(236,230,211,.22));
    background:transparent;color:var(--text,#ece6d3);transition:all .15s;text-decoration:none;display:inline-flex;align-items:center;gap:6px;line-height:1}
  .ssh-btn:hover{border-color:var(--accent,#e3a83f)}
  .ssh-btn.primary{background:var(--accent,#e3a83f);border-color:var(--accent,#e3a83f);color:var(--on-accent,#101511)}
  .ssh-btn.ghost{border-color:transparent;color:var(--muted,#8f998b)}
  .ssh-overlay{position:fixed;inset:0;z-index:1000;background:rgba(6,8,7,.72);display:flex;align-items:center;justify-content:center;
    padding:20px;opacity:0;transition:opacity .2s;font-family:'DM Sans',sans-serif}
  .ssh-overlay.on{opacity:1}
  .ssh-modal{width:min(440px,100%);max-height:calc(100vh - 40px);overflow:auto;background:var(--surface,#161d18);
    border:1px solid var(--border2,rgba(236,230,211,.22));border-radius:16px;padding:20px;color:var(--text,#ece6d3);position:relative}
  .ssh-modal h3{font:400 20px 'Gloock',Georgia,serif;margin:0 0 4px}
  .ssh-modal .sub{font-size:12.5px;color:var(--muted,#8f998b);margin:0 0 14px}
  .ssh-x{position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:8px;border:none;background:transparent;
    color:var(--muted,#8f998b);font-size:20px;cursor:pointer;line-height:1}
  .ssh-x:hover{color:var(--text,#ece6d3)}
  .ssh-prev{width:100%;aspect-ratio:4/5;border-radius:10px;border:1px solid var(--border,rgba(236,230,211,.1));
    background:#101511;display:block;object-fit:cover;margin-bottom:14px}
  .ssh-main{display:flex;gap:8px;margin-bottom:10px}
  .ssh-main .ssh-btn{flex:1;justify-content:center;padding:10px 12px;font-size:13px}
  .ssh-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  .ssh-grid .ssh-btn{justify-content:center;padding:9px 4px;font-size:12px}
  .ssh-note{font-size:11.5px;color:var(--muted,#8f998b);line-height:1.5;margin:12px 0 0}
  .ssh-copied{color:var(--green,#8fbf7f)!important;border-color:var(--green,#8fbf7f)!important}
  .ssh-result-btn{margin-top:4px}
  .ssh-invite{margin:4px 0 16px;text-align:center}
  .ssh-invite .lbl{font:500 10.5px 'DM Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#8f998b);margin-bottom:8px}
  .ssh-invite .row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
  @media (max-width:520px){.ssh-corner{right:12px;bottom:12px;width:36px;height:36px}.ssh-nudge{right:12px;left:12px;width:auto;bottom:58px}
    .ssh-grid{grid-template-columns:repeat(3,1fr)}}
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const ICON_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';

  // ── Helpers ───────────────────────────────────────────────────────────────
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const accent = () => (getComputedStyle(document.body).getPropertyValue('--accent') ||
                        getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#e3a83f').trim() || '#e3a83f';
  const withSource = (url, src) => url + (url.includes('?') ? '&' : '?') + 'utm_source=' + src;
  const stripEmoji = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();

  async function username() {
    try {
      if (!window.SonicSandbox?.getUser()) return null;
      const p = await SonicSandbox.getProfile();
      return p?.username ? '@' + p.username : null;
    } catch { return null; }
  }

  // ── Card drawing ──────────────────────────────────────────────────────────
  let fontsReady = null;
  function loadFonts() {
    if (fontsReady) return fontsReady;
    const faces = [
      ['Gloock', '/fonts/gloock-latin-400-normal.woff2', '400'],
      ['DM Sans', '/fonts/dm-sans-latin-400-normal.woff2', '400'],
      ['DM Sans', '/fonts/dm-sans-latin-500-normal.woff2', '500'],
      ['DM Mono', '/fonts/dm-mono-latin-500-normal.woff2', '500'],
    ];
    fontsReady = Promise.all(faces.map(([f, u, w]) => {
      try { const ff = new FontFace(f, `url(${u})`, { weight: w }); document.fonts.add(ff); return ff.load().catch(() => {}); }
      catch { return Promise.resolve(); }
    }));
    return fontsReady;
  }

  function fitText(ctx, text, maxW, size, font) {
    let s = size;
    do { ctx.font = font.replace('{s}', s); s -= 4; } while (ctx.measureText(text).width > maxW && s > 24);
    return s + 4;
  }

  // data: { eyebrow, title, big, bigLabel, stats:[[value,label]], line, user, url }
  async function drawCard(data) {
    await loadFonts();
    const W = 1080, H = 1350, P = 96;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const acc = accent();

    // background
    const g = x.createRadialGradient(W * 0.85, H * 0.12, 40, W * 0.85, H * 0.12, W * 1.1);
    g.addColorStop(0, '#1d2820'); g.addColorStop(1, '#0f1410');
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    // thin frame
    x.strokeStyle = 'rgba(236,230,211,0.10)'; x.lineWidth = 2;
    x.strokeRect(40, 40, W - 80, H - 80);

    // eyebrow
    x.fillStyle = acc; x.font = "500 26px 'DM Mono', monospace";
    x.textBaseline = 'alphabetic';
    if (x.letterSpacing !== undefined) x.letterSpacing = '6px';
    x.fillText(String(data.eyebrow || '').toUpperCase(), P, 170);
    if (x.letterSpacing !== undefined) x.letterSpacing = '0px';

    // title
    x.fillStyle = '#ece6d3';
    fitText(x, data.title, W - P * 2, 96, "400 {s}px 'Gloock', Georgia, serif");
    x.fillText(data.title, P, 290);

    // waveform accent
    x.save(); x.globalAlpha = 0.5; x.strokeStyle = acc; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath();
    const wy = 400, wx0 = P, wx1 = W - P;
    for (let i = 0; i <= 240; i++) {
      const t = i / 240, px = wx0 + (wx1 - wx0) * t;
      const env = Math.sin(Math.PI * t) ** 1.5;
      const py = wy + Math.sin(t * 38) * 26 * env * (0.6 + 0.4 * Math.sin(t * 7));
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke(); x.restore();

    // big number
    x.fillStyle = '#ece6d3';
    fitText(x, data.big, W - P * 2, 260, "400 {s}px 'Gloock', Georgia, serif");
    x.fillText(data.big, P - 6, 720);
    x.fillStyle = '#8f998b'; x.font = "500 28px 'DM Mono', monospace";
    if (x.letterSpacing !== undefined) x.letterSpacing = '4px';
    x.fillText(String(data.bigLabel || '').toUpperCase(), P, 790);
    if (x.letterSpacing !== undefined) x.letterSpacing = '0px';

    // stats row
    const stats = (data.stats || []).slice(0, 3);
    if (stats.length) {
      x.strokeStyle = 'rgba(236,230,211,0.12)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(P, 880); x.lineTo(W - P, 880); x.stroke();
      const colW = (W - P * 2) / stats.length;
      stats.forEach(([v, l], i) => {
        const cx = P + colW * i;
        x.fillStyle = '#ece6d3'; x.font = "500 64px 'DM Mono', monospace";
        x.fillText(String(v), cx, 990);
        x.fillStyle = '#8f998b'; x.font = "500 22px 'DM Mono', monospace";
        if (x.letterSpacing !== undefined) x.letterSpacing = '3px';
        x.fillText(String(l).toUpperCase(), cx, 1036);
        if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
      });
    }

    // optional line (e.g. invite code / user)
    if (data.line) {
      x.fillStyle = '#c9c3b0'; x.font = "400 38px 'DM Sans', sans-serif";
      x.fillText(data.line, P, stats.length ? 1130 : 900);
    }

    // footer
    x.fillStyle = '#ece6d3'; x.font = "400 40px 'Gloock', Georgia, serif";
    x.fillText('Sonic', P, H - 120);
    const sw = x.measureText('Sonic').width;
    x.fillStyle = acc; x.fillText('Sandbox', P + sw, H - 120);
    x.fillStyle = '#8f998b'; x.font = "500 24px 'DM Mono', monospace";
    const u = (data.urlLabel || data.url).replace(/^https?:\/\//, '');
    x.textAlign = 'right'; x.fillText(u, W - P, H - 122); x.textAlign = 'left';
    if (data.user) {
      x.fillStyle = '#8f998b'; x.font = "500 24px 'DM Mono', monospace";
      x.textAlign = 'right'; x.fillText(data.user, W - P, 170); x.textAlign = 'left';
    }
    return c;
  }

  // ── Share modal ───────────────────────────────────────────────────────────
  let overlay = null;
  function closeModal() {
    if (!overlay) return;
    const o = overlay; overlay = null;
    o.classList.remove('on'); setTimeout(() => o.remove(), 200);
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') closeModal(); }

  // opts: { heading, sub, card (data for drawCard), text, url, subject, campaign, filename }
  async function openShare(opts) {
    closeModal();
    overlay = document.createElement('div');
    overlay.className = 'ssh-overlay';
    overlay.innerHTML = `
      <div class="ssh-modal" role="dialog" aria-modal="true" aria-label="${esc(opts.heading)}">
        <button class="ssh-x" aria-label="Close">×</button>
        <h3>${esc(opts.heading)}</h3>
        <p class="sub">${esc(opts.sub || '')}</p>
        <img class="ssh-prev" alt="Share card preview">
        <div class="ssh-main">
          <button class="ssh-btn primary" data-a="native">${ICON_SHARE.replace('<svg', '<svg width="14" height="14"')} Share…</button>
          <button class="ssh-btn" data-a="save">Save image</button>
          <button class="ssh-btn" data-a="copy">Copy link</button>
        </div>
        <div class="ssh-grid">
          <a class="ssh-btn" data-a="sms">Text</a>
          <a class="ssh-btn" data-a="email">Email</a>
          <a class="ssh-btn" data-a="whatsapp" target="_blank" rel="noopener">WhatsApp</a>
          <a class="ssh-btn" data-a="x" target="_blank" rel="noopener">X</a>
          <a class="ssh-btn" data-a="facebook" target="_blank" rel="noopener">Facebook</a>
          <a class="ssh-btn" data-a="reddit" target="_blank" rel="noopener">Reddit</a>
          <a class="ssh-btn" data-a="threads" target="_blank" rel="noopener">Threads</a>
          <a class="ssh-btn" data-a="bluesky" target="_blank" rel="noopener">Bluesky</a>
        </div>
        <p class="ssh-note">Instagram, TikTok or YouTube: on your phone, tap <strong>Share…</strong> and pick the app.
          On a computer, <strong>Save image</strong> and post it from there.</p>
      </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay && overlay.classList.add('on'));
    overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
    overlay.querySelector('.ssh-x').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKey);

    const camp = opts.campaign || 'share';
    const u = src => withSource(opts.url, src);
    const msg = src => `${opts.text} ${u(src)}`;
    const hrefs = {
      sms: `sms:?&body=${encodeURIComponent(msg('sms'))}`,
      email: `mailto:?subject=${encodeURIComponent(opts.subject || 'SonicSandbox')}&body=${encodeURIComponent(msg('email'))}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(msg('whatsapp'))}`,
      x: `https://x.com/intent/post?text=${encodeURIComponent(opts.text)}&url=${encodeURIComponent(u('x'))}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u('facebook'))}`,
      reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(u('reddit'))}&title=${encodeURIComponent(opts.text)}`,
      threads: `https://www.threads.net/intent/post?text=${encodeURIComponent(msg('threads'))}`,
      bluesky: `https://bsky.app/intent/compose?text=${encodeURIComponent(msg('bluesky'))}`,
    };
    overlay.querySelectorAll('a[data-a]').forEach(a => {
      a.href = hrefs[a.dataset.a];
      a.addEventListener('click', () => track(camp, a.dataset.a));
    });

    // draw card
    let canvas = null, dataUrl = null, blob = null;
    try {
      canvas = await drawCard(opts.card);
      dataUrl = canvas.toDataURL('image/png');
      if (overlay) overlay.querySelector('.ssh-prev').src = dataUrl;
      blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    } catch (err) { console.warn('[SonicShare] card render failed', err); }

    const file = blob ? new File([blob], (opts.filename || 'sonicsandbox') + '.png', { type: 'image/png' }) : null;
    const canShareFile = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
    const nativeBtn = overlay?.querySelector('[data-a="native"]');
    if (nativeBtn && !navigator.share) nativeBtn.style.display = 'none';

    nativeBtn?.addEventListener('click', async () => {
      track(camp, 'native');
      try {
        if (canShareFile) await navigator.share({ files: [file], text: msg('share'), title: opts.subject || 'SonicSandbox' });
        else await navigator.share({ text: opts.text, url: u('share'), title: opts.subject || 'SonicSandbox' });
      } catch { /* user cancelled */ }
    });
    overlay?.querySelector('[data-a="save"]').addEventListener('click', () => {
      track(camp, 'save');
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl; a.download = (opts.filename || 'sonicsandbox') + '.png';
      document.body.appendChild(a); a.click(); a.remove();
    });
    overlay?.querySelector('[data-a="copy"]').addEventListener('click', async e => {
      track(camp, 'copy');
      const btn = e.currentTarget;
      try { await navigator.clipboard.writeText(msg('link')); } catch { prompt('Copy this link:', msg('link')); return; }
      btn.textContent = 'Copied'; btn.classList.add('ssh-copied');
      setTimeout(() => { btn.textContent = 'Copy link'; btn.classList.remove('ssh-copied'); }, 1800);
    });
  }

  function track(campaign, channel) {
    try { window.umami && umami.track('share', { campaign, channel, game: tally.game || pageGame }); } catch {}
  }

  // ── Score card ────────────────────────────────────────────────────────────
  async function openScoreCard() {
    const game = tally.game || pageGame;
    const name = GAMES[game] || 'Ear Training';
    if (!tally.rounds) return;
    const accPct = Math.round((tally.correct / tally.rounds) * 100);
    const avg = tally.scored ? Math.round(tally.scoreSum / tally.scored) : null;
    const user = await username();
    const url = `${SITE}/${game}/`;
    const stats = [[tally.rounds, 'Rounds']];
    if (avg !== null) stats.push([avg, 'Avg score']);
    stats.push([tally.best, 'Best streak']);
    openShare({
      heading: 'Share your score',
      sub: `${name} · ${tally.rounds} rounds this session`,
      card: { eyebrow: SKILL[game] || 'ear training', title: name, big: accPct + '%', bigLabel: 'Accuracy', stats, user, url },
      text: `I scored ${accPct}% on ${name} (${tally.rounds} rounds of ${SKILL[game] || 'ear training'}) on SonicSandbox. Think your ears can beat it?`,
      subject: `My ${name} score on SonicSandbox`,
      url, campaign: 'score', filename: `sonicsandbox-${game}`,
    });
  }

  // ── Corner button + nudge ─────────────────────────────────────────────────
  let corner = null;
  function showCornerButton() {
    if (corner || inBattle) return;
    corner = document.createElement('button');
    corner.className = 'ssh-corner';
    corner.setAttribute('aria-label', 'Share your score');
    corner.innerHTML = ICON_SHARE + '<span class="ssh-tip">Share your score</span>';
    corner.addEventListener('click', () => { hideNudge(); openScoreCard(); });
    document.body.appendChild(corner);
    requestAnimationFrame(() => requestAnimationFrame(() => corner.classList.add('on')));
  }

  let nudge = null, nudgeTimer = null;
  function hideNudge() {
    clearTimeout(nudgeTimer);
    if (!nudge) return;
    const n = nudge; nudge = null; n.classList.remove('on'); setTimeout(() => n.remove(), 350);
  }
  function maybeNudge() {
    const key = 'ss:share-nudged:' + (tally.game || pageGame);
    try {
      if (sessionStorage.getItem(key)) return;
      if (+localStorage.getItem('ss:share-nudge-dismissed') >= 3) return; // they've said no enough times
      sessionStorage.setItem(key, '1');
    } catch {}
    const accPct = Math.round((tally.correct / tally.rounds) * 100);
    nudge = document.createElement('div');
    nudge.className = 'ssh-nudge';
    nudge.setAttribute('role', 'status');
    nudge.innerHTML = `<div class="k">${tally.rounds} rounds · ${accPct}%</div>
      <div class="t">Nice set. Want a score card to share?</div>
      <div class="row"><button class="ssh-btn primary" data-n="go">Share</button><button class="ssh-btn ghost" data-n="no">Not now</button></div>`;
    document.body.appendChild(nudge);
    requestAnimationFrame(() => requestAnimationFrame(() => nudge && nudge.classList.add('on')));
    nudge.querySelector('[data-n="go"]').addEventListener('click', () => { hideNudge(); openScoreCard(); });
    nudge.querySelector('[data-n="no"]').addEventListener('click', () => {
      try { localStorage.setItem('ss:share-nudge-dismissed', String(+localStorage.getItem('ss:share-nudge-dismissed') + 1)); } catch {}
      hideNudge();
    });
    nudgeTimer = setTimeout(hideNudge, 10000);
  }

  // ── Battle result screens (in game pages) ─────────────────────────────────
  // Works with both result overlays used across games:
  //   #battleResult (#brOutcome, #brScores)  and  #eqBattleResult (#eqbrOutcome, #eqbrScores)
  function hookBattleResult(overlayId, outcomeId, scoresId) {
    const ov = document.getElementById(overlayId);
    if (!ov) return;
    const addBtn = () => {
      if (ov.style.display === 'none' || ov.querySelector('.ssh-result-btn')) return;
      const row = ov.querySelector('div[style*="display:flex"]') || ov;
      const b = document.createElement('button');
      b.className = 'ssh-btn ssh-result-btn';
      b.style.cssText = 'padding:12px 20px;font-family:\'DM Mono\',monospace;font-size:14px;border-radius:10px;';
      b.innerHTML = ICON_SHARE.replace('<svg', '<svg width="14" height="14"') + ' Share result';
      b.addEventListener('click', () => openBattleResult(outcomeId, scoresId));
      row.appendChild(b);
    };
    new MutationObserver(addBtn).observe(ov, { attributes: true, attributeFilter: ['style'] });
    addBtn();
  }

  async function openBattleResult(outcomeId, scoresId) {
    const game = GAMES[pageGame] ? pageGame : 'freq-quiz';
    const name = GAMES[game];
    const outcome = stripEmoji(document.getElementById(outcomeId)?.textContent);
    const lines = (document.getElementById(scoresId)?.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
    const parse = l => { const m = l.match(/^(.*?):\s*(-?\d+)/); return m ? [m[1].trim(), m[2]] : [l, '']; };
    const [me, myPts] = parse(lines[0] || 'You: 0');
    const [opp, oppPts] = parse(lines[1] || 'Opponent: 0');
    const won = /win/i.test(outcome), tied = /tie/i.test(outcome);
    const verb = won ? 'won' : tied ? 'tied' : 'played';
    const user = await username();
    const url = `${SITE}/battle/?game=${game}`;
    openShare({
      heading: 'Share your battle',
      sub: `${name} · ${outcome}`,
      card: {
        eyebrow: 'Battle result', title: name, big: `${myPts}–${oppPts}`,
        bigLabel: won ? 'Victory' : tied ? 'Draw' : 'Final score',
        stats: [], line: `${me}  vs  ${opp}`, user, url, urlLabel: 'sonicsandbox.app/battle',
      },
      text: `I ${verb} a ${name} battle on SonicSandbox, ${myPts}–${oppPts}. Think you can beat me?`,
      subject: `${name} battle on SonicSandbox`,
      url, campaign: 'battle', filename: `sonicsandbox-battle-${game}`,
    });
  }

  // ── Battle invite (battle lobby) ──────────────────────────────────────────
  async function openInvite({ code, game }) {
    const name = GAMES[game] || 'ear training';
    const user = await username();
    const url = `${SITE}/battle/?code=${encodeURIComponent(code)}`;
    openShare({
      heading: 'Invite someone to battle',
      sub: `${GAMES[game] || 'Battle'} · room ${code}`,
      card: {
        eyebrow: 'Battle invite', title: GAMES[game] || 'Battle Mode', big: code, bigLabel: 'Room code',
        stats: [], line: 'Same audio. Same rounds. Best ears win.', user, url, urlLabel: 'sonicsandbox.app/battle',
      },
      text: `Battle me in ${name} on SonicSandbox. Same audio, same rounds, best ears win. Room code ${code}:`,
      subject: `Battle me in ${name} on SonicSandbox`,
      url, campaign: 'invite', filename: `sonicsandbox-invite-${code}`,
    });
  }

  // Inline invite row (used in the battle lobby waiting panel)
  function renderInviteRow(container, { code, game }) {
    const name = GAMES[game] || 'ear training';
    const url = `${SITE}/battle/?code=${encodeURIComponent(code)}`;
    const text = `Battle me in ${name} on SonicSandbox. Room code ${code}: `;
    container.innerHTML = `<div class="ssh-invite">
      <div class="lbl">Or send an invite link</div>
      <div class="row">
        <button class="ssh-btn" data-i="copy">Copy link</button>
        <a class="ssh-btn" data-i="sms" href="sms:?&body=${encodeURIComponent(text + withSource(url, 'sms'))}">Text</a>
        <a class="ssh-btn" data-i="whatsapp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text + withSource(url, 'whatsapp'))}">WhatsApp</a>
        <a class="ssh-btn" data-i="email" href="mailto:?subject=${encodeURIComponent('Battle me on SonicSandbox')}&body=${encodeURIComponent(text + withSource(url, 'email'))}">Email</a>
        <button class="ssh-btn" data-i="more">More…</button>
      </div></div>`;
    container.querySelector('[data-i="copy"]').addEventListener('click', async e => {
      track('invite', 'copy');
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(withSource(url, 'link')); } catch { prompt('Copy this link:', url); return; }
      b.textContent = 'Copied'; b.classList.add('ssh-copied');
      setTimeout(() => { b.textContent = 'Copy link'; b.classList.remove('ssh-copied'); }, 1800);
    });
    container.querySelectorAll('a[data-i]').forEach(a => a.addEventListener('click', () => track('invite', a.dataset.i)));
    container.querySelector('[data-i="more"]').addEventListener('click', () => openInvite({ code, game }));
  }

  function init() {
    hookBattleResult('battleResult', 'brOutcome', 'brScores');
    hookBattleResult('eqBattleResult', 'eqbrOutcome', 'eqbrScores');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.SonicShare = { openScoreCard, openInvite, renderInviteRow, _tally: tally };
})();
