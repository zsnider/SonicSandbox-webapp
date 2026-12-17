/* SonicSandbox Autoplay Bot
 * Plays a SonicSandbox game round after round so you can screen-record it.
 * Run it on a game page (DevTools Snippet, console paste, or the bookmarklet).
 * It uses whatever audio source you picked, including your own Upload Folder.
 * Press Esc at any time to stop. The control panel hides itself while the bot plays.
 * Your music keeps playing across rounds; the arrow keys still seek / change track while it runs.
 */
(() => {
  if (window.__ssBot) { window.__ssBot.showPanel(); return; }

  // ── Settings (the panel edits these) ─────────────────────────────────────
  const S = {
    rounds: 5,          // rounds to play (0 = until you press Esc)
    accuracy: 0.9,      // 0..1: chance of a right answer / how close matches get
    pace: 'normal',     // 'slow' | 'normal' | 'fast'
    cursor: true,       // draw an animated cursor (your real mouse doesn't move)
    autoScroll: true,   // keep the control being used in view
    hidePanel: true,    // hide this panel while playing
  };
  const PACE = { slow: 1.5, normal: 1, fast: 0.65 };
  const T = ms => Math.round(ms * PACE[S.pace]);

  // ── Small helpers ─────────────────────────────────────────────────────────
  let running = false, stopFlag = false;
  const sleep = ms => new Promise((res, rej) => { const t0 = Date.now(); const iv = setInterval(() => { if (stopFlag) { clearInterval(iv); rej(new Error('stopped')); } else if (Date.now() - t0 >= ms) { clearInterval(iv); res(); } }, 30); });
  const $ = s => typeof s === 'string' ? document.querySelector(s) : s;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hit = () => Math.random() < S.accuracy;
  // Game state lives in top-level `let` variables, which only page scripts can see. The site's CSP blocks
  // eval but allows inline <script>, so reads/writes go through a tiny injected script.
  const run = code => { const sc = document.createElement('script'); sc.textContent = code; document.documentElement.appendChild(sc); sc.remove(); };
  const g = expr => { window.__ssBotV = undefined; run(`try { window.__ssBotV = (${expr}); } catch (e) { window.__ssBotV = undefined; }`); return window.__ssBotV; };
  const set = (name, v) => { window.__ssBotV = v; run(`try { ${name} = window.__ssBotV; } catch (e) {}`); };
  const call = (fn, ...a) => { const f = g(fn); return typeof f === 'function' ? f(...a) : undefined; };
  const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const tween = (ms, fn) => new Promise(res => { const t0 = performance.now(); const f = () => { if (stopFlag) return res(); const p = Math.min(1, (performance.now() - t0) / ms); fn(ease(p)); p < 1 ? requestAnimationFrame(f) : res(); }; f(); });

  // ── Cursor overlay ────────────────────────────────────────────────────────
  const css = document.createElement('style');
  css.textContent = `
    #ssbot-cur{position:fixed;left:0;top:0;z-index:2147483646;width:26px;height:26px;margin:-3px 0 0 -3px;pointer-events:none;opacity:0;transition:opacity .3s;filter:drop-shadow(0 3px 6px rgba(0,0,0,.6))}
    #ssbot-cur.on{opacity:1}
    .ssbot-rip{position:fixed;z-index:2147483645;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #efc06a;pointer-events:none;animation:ssbotrip .5s ease-out forwards}
    @keyframes ssbotrip{to{transform:scale(4);opacity:0}}
    #ssbot-panel{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:270px;padding:14px 16px;border-radius:14px;background:#121812;border:1px solid rgba(236,230,211,.2);box-shadow:0 18px 50px rgba(0,0,0,.5);color:#ece6d3;font:13px/1.4 'DM Sans',system-ui,sans-serif}
    #ssbot-panel h4{margin:0 0 2px;font:400 18px 'Gloock',serif}
    #ssbot-panel .sub{color:#8f998b;font-size:12px;margin-bottom:10px}
    #ssbot-panel label{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0}
    #ssbot-panel input[type=number],#ssbot-panel select{width:90px;background:#1e2720;color:#ece6d3;border:1px solid rgba(236,230,211,.2);border-radius:6px;padding:3px 6px}
    #ssbot-panel input[type=range]{width:110px}
    #ssbot-panel .row{display:flex;gap:8px;margin-top:10px}
    #ssbot-panel button{flex:1;padding:7px 0;border-radius:8px;border:1px solid rgba(236,230,211,.25);background:#1e2720;color:#ece6d3;cursor:pointer;font:600 13px 'DM Sans',sans-serif}
    #ssbot-panel button.go{background:#e3a83f;color:#101511;border-color:#e3a83f}
    #ssbot-panel .note{margin-top:8px;color:#8f998b;font-size:11.5px}`;
  document.head.appendChild(css);
  const cur = document.createElement('div'); cur.id = 'ssbot-cur';
  cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.4L21 11z" fill="#ece6d3" stroke="#101511" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  document.body.appendChild(cur);
  let cx = innerWidth * 0.6, cy = innerHeight * 0.6;
  const place = () => { cur.style.transform = `translate(${cx}px,${cy}px)`; };
  const showCur = on => cur.classList.toggle('on', on && S.cursor);
  const moveTo = async (x, y, ms = 650) => { if (!S.cursor) { cx = x; cy = y; return; } showCur(true); const x0 = cx, y0 = cy; await tween(T(ms) * 0.8 + 120, e => { cx = x0 + (x - x0) * e; cy = y0 + (y - y0) * e; place(); }); };
  const ripple = () => { if (!S.cursor) return; const r = document.createElement('div'); r.className = 'ssbot-rip'; r.style.left = cx + 'px'; r.style.top = cy + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 600); };
  const center = el => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  async function view(el) {
    if (!S.autoScroll || !el) return;
    const b = el.getBoundingClientRect(), m = 70;
    if (b.top >= m && b.bottom <= innerHeight - m) return;
    const y0 = scrollY, y1 = Math.max(0, scrollY + b.top - (innerHeight - b.height) / 2);
    await tween(T(700), e => scrollTo(0, y0 + (y1 - y0) * e));
  }
  const onScreen = el => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };
  async function point(sel, ms) { const el = $(sel); if (!el) return null; await view(el); const [x, y] = center(el); await moveTo(x, y, ms); return el; }
  async function click(sel, ms) { const el = await point(sel, ms); if (!el) return null; ripple(); el.click(); return el; }
  // minor clicks (A/B toggles, play): never scroll for them; if off-screen, click without the cursor
  async function tap(sel, ms) { const el = $(sel); if (!el) return null; if (!onScreen(el)) { el.click(); return el; } const [x, y] = center(el); await moveTo(x, y, ms); ripple(); el.click(); return el; }
  // drag: move to element, then animate `fn(e)` which returns the cursor's [x,y]
  async function drag(sel, ms, fn) { await point(sel); ripple(); await tween(T(ms), e => { const p = fn(e); if (p) { [cx, cy] = p; place(); } }); }

  // ── Games ─────────────────────────────────────────────────────────────────
  // A round that's live and unanswered is used as-is, so starting the bot never restarts audio.
  const live = () => g('roundActive') === true && g('answered') === false;
  const clearNext = () => { clearTimeout(g('typeof nextTimeout !== "undefined" ? nextTimeout : null')); clearTimeout(window._nextTimeout); };
  async function newRoundBtn(sel = 'button[onclick="newRound()"]') { clearNext(); if (live()) return; const b = [...document.querySelectorAll(sel)].find(x => x.offsetParent) || $(sel); if (b) await click(b); else call('newRound'); }
  const FQ_BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const nearWrong = (list, right) => { const i = list.indexOf(right); const opts = [list[i - 1], list[i + 1]].filter(v => v !== undefined); return opts[Math.floor(Math.random() * opts.length)] ?? right; };

  async function listenAB(targetSel, drySel, mineSel) {
    await tap(targetSel); await sleep(T(rnd(2600, 3400)));
    await tap(drySel); await sleep(T(rnd(1400, 1900)));
    await tap(targetSel); await sleep(T(rnd(1600, 2200)));
    if (mineSel) { await tap(mineSel); await sleep(T(500)); }
  }

  async function knobs(keys, updFn, throttle) {
    const tgt = g('targetSettings'), usr = g('userSettings'), P = g('PARAMS');
    for (const k of keys) {
      const el = $('#knob-user-' + k); if (!el || tgt[k] === undefined) continue;
      const span = P[k].max - P[k].min, err = (1 - S.accuracy) * span * rnd(0.05, 0.25) * (Math.random() < .5 ? -1 : 1);
      const v1 = Math.min(P[k].max, Math.max(P[k].min, tgt[k] + err)), v0 = usr[k];
      await view(el); const [x, y] = center(el); await moveTo(x, y); ripple();
      let last = 0;
      await tween(T(1500), e => { usr[k] = v0 + (v1 - v0) * e; call('updateUserKnob', k); const n = performance.now(); if (n - last > throttle) { call(updFn); last = n; } cy = y - 40 * e * Math.sign(v1 - v0 || 1); place(); });
      call(updFn); await sleep(T(450));
    }
  }

  const GAMES = {
    'freq-quiz': {
      name: 'Freq Quiz',
      async round() {
        clearNext();
        if (!live()) { await point('#btnPlay'); ripple(); call('newRound'); }
        else if (!g('isPlaying')) await tap('#btnPlay');
        await sleep(T(rnd(1800, 2600)));
        await tap('#monDry'); await sleep(T(rnd(1300, 1800)));
        await tap('#monFiltered'); await sleep(T(rnd(1500, 2300)));
        const active = FQ_BANDS.filter(f => g('activeFreqs').has(f)), right = g('targetFreq');
        const pick = hit() ? right : nearWrong(active, right);
        await click('#freq-' + pick, 800);
        await sleep(80); clearNext();
        await sleep(T(2600));
      },
    },
    'eq-match': {
      name: 'EQ Match',
      async round() {
        await newRoundBtn(); await sleep(T(700));
        await listenAB('#btnTarget', '#btnDry', '#btnMine');
        const cv = $('#eqCanvas'), freqToX = g('freqToX'), gainToY = g('gainToY');
        const ub = g('userBands'), tb = g('targetBands');
        for (let i = 0; i < ub.length; i++) {
          const b = ub[i], t = tb[i], noGain = ['lowpass', 'highpass', 'notch'].includes(t.type);
          const octErr = (1 - S.accuracy) * rnd(0.1, 0.9) * (Math.random() < .5 ? -1 : 1);
          const f1 = t.frequency * Math.pow(2, octErr), g1 = noGain ? (b.gain || 0) : (t.gain || 0) + (1 - S.accuracy) * rnd(-5, 5);
          const lf0 = Math.log(b.frequency), lf1 = Math.log(f1), g0 = b.gain || 0;
          const pos = () => { const r = cv.getBoundingClientRect(); return [r.left + freqToX(b.frequency, cv.clientWidth), r.top + gainToY(b.gain || 0, cv.clientHeight)]; };
          await view(cv); const [x, y] = pos(); await moveTo(x, y); ripple(); set('hovering', i);
          await tween(T(1700), e => { b.frequency = Math.exp(lf0 + (lf1 - lf0) * e); if (!noGain) b.gain = g0 + (g1 - g0) * e; call('liveUpdateFilter', i); call('updateBandChip', i); call('drawEQ'); [cx, cy] = pos(); place(); });
          set('hovering', null); call('drawEQ'); await sleep(T(500));
        }
        await tap('#btnTarget'); await sleep(T(1700));
        await tap('#btnMine'); await sleep(T(1700));
        await click('#btnCheck', 800); await sleep(T(3800));
      },
    },
    'compressor': {
      name: 'Compressor',
      async round() {
        await newRoundBtn(); await sleep(T(700));
        await listenAB('#btnTarget', '#btnDry', '#btnUser');
        const keys = [...g('activeParams')]; if (g('difficulty') !== 'custom' && !keys.includes('makeup')) keys.push('makeup');
        await knobs(keys, 'liveUpdateUserComp', 60);
        await tap('#btnTarget'); await sleep(T(1700));
        await tap('#btnUser'); await sleep(T(1700));
        await click('#btnCheck', 800); await sleep(T(600));
        await view($('#knob-user-threshold')); await sleep(T(3600));
      },
    },
    'reverb-master': {
      name: 'Reverb Master',
      async round() {
        await newRoundBtn(); await sleep(T(700));
        await listenAB('#btnTarget', '#btnDry', '#btnUser');
        await knobs([...g('activeParams')], 'liveUpdateUserReverb', 300);
        await tap('#btnTarget'); await sleep(T(1900));
        await tap('#btnUser'); await sleep(T(1900));
        await click('#btnCheck', 800); await sleep(T(600));
        await view($('#knob-user-roomSize')); await sleep(T(3600));
      },
    },
    'spatial-specialist': {
      name: 'Spatial Specialist',
      async round() {
        clearNext();
        if (!live()) { if (!g('roundActive') && !g('isPlaying')) await click('#btnPlayPause'); else await click('button[onclick="startRound()"]'); }
        await sleep(T(rnd(3000, 4000)));
        const width = g('gameMode') === 'width', tp = g('targetPan');
        const ans = Math.max(width ? 0 : -1, Math.min(1, tp + (1 - S.accuracy) * rnd(-0.6, 0.6)));
        const track = $('#rulerTrack'), p0 = g('userPan');
        await drag('#userHandle', 1200, e => { const p = p0 + (ans - p0) * e; call('updatePanUI', p); const r = track.getBoundingClientRect(); const x = width ? 50 + p * 50 : (p + 1) * 50; return [r.left + r.width * x / 100, cy]; });
        call('submitAnswer'); await sleep(60); clearTimeout(window._nextTimeout);
        await sleep(T(3000));
      },
    },
    'quick-eq': {
      name: 'Quick EQ',
      async round() {
        await newRoundBtn(); await sleep(T(600));
        if (!g('isPlaying')) await tap('#btnPlayPause');
        await sleep(T(rnd(2200, 2800)));
        await tap(`[onclick="setMonitor('dry')"]`); await sleep(T(rnd(1300, 1800)));
        await tap(`[onclick="setMonitor('target')"]`); await sleep(T(rnd(1600, 2200)));
        const right = g('correctChoice'), pick = hit() ? right : (right === 'A' ? 'B' : 'A');
        await point(`[onclick="cardPick('${pick === 'A' ? 'B' : 'A'}')"]`, 700); await sleep(T(500));
        await click(`[onclick="cardPick('${pick}')"]`, 600);
        await sleep(80); clearNext(); await sleep(T(2800));
      },
    },
    'quick-compress': {
      name: 'Quick Compress',
      async round() {
        await newRoundBtn(); await sleep(T(600));
        await tap('#btnPlayA'); await sleep(T(rnd(2200, 2800)));
        await tap('#btnPlayB'); await sleep(T(rnd(2200, 2800)));
        if (Math.random() < 0.5) { await tap('#btnPlayA'); await sleep(T(1600)); }
        const right = g('compressedSide'), pick = hit() ? right : (right === 'A' ? 'B' : 'A');
        await click('#btn' + pick, 700);
        await sleep(80); clearNext(); await sleep(T(2800));
      },
    },
    'level-logic': {
      name: 'Level Logic',
      async round() {
        clearNext();
        if (!live()) { await click('#btnPlay'); }
        await sleep(T(rnd(1800, 2400)));
        await tap('#btnA'); await sleep(T(rnd(1300, 1800)));
        await tap('#btnB'); await sleep(T(rnd(1500, 2000)));
        const right = String(g('targetDb'));
        const opts = [...document.querySelectorAll('#dbGrid .db-btn')].map(b => b.dataset.db);
        const i = opts.indexOf(right), near = [opts[i - 1], opts[i + 1]].filter(Boolean);
        const pick = hit() || !near.length ? right : near[Math.floor(Math.random() * near.length)];
        await click(`#dbGrid .db-btn[data-db="${pick}"]`, 700);
        await sleep(80); clearNext(); await sleep(T(2800));
      },
    },
    'freq-hunter': {
      name: 'Freq Hunter',
      async round() {
        clearNext();
        if (!live()) await click('button[onclick="startRound()"]');
        await sleep(T(rnd(3200, 4200)));
        const cv = $('#sonarGrid'); await view(cv);
        const W = cv.clientWidth, H = cv.clientHeight, mode = g('gameMode');
        const err = 1 - S.accuracy;
        let tx = g('panToX')(g('targetPan'), W), ty = g('freqToY')(g('targetFreq'), H);
        tx += err * rnd(-0.25, 0.25) * W; ty += err * rnd(-0.25, 0.25) * H;
        if (mode === 'freq') tx = W / 2;
        if (mode === 'pan') ty = g('freqToY')(1000, H);
        tx = Math.max(4, Math.min(W - 4, tx)); ty = Math.max(4, Math.min(H - 4, ty));
        const r0 = cv.getBoundingClientRect();
        const sx = cx, sy = cy, ex = r0.left + tx, ey = r0.top + ty;
        if (S.cursor) showCur(true);
        await tween(T(1300), e => {
          // wander toward the target so the sonar hover cross follows the cursor
          cx = sx + (ex - sx) * e + Math.sin(e * Math.PI * 2) * 40 * (1 - e); cy = sy + (ey - sy) * e; place();
          cv.dispatchEvent(new MouseEvent('mousemove', { clientX: cx, clientY: cy, bubbles: true }));
        });
        await sleep(T(400)); ripple();
        cv.dispatchEvent(new MouseEvent('click', { clientX: ex, clientY: ey, bubbles: true }));
        await sleep(80); clearNext(); await sleep(T(3200));
      },
    },
    'signal-chain-architect': {
      name: 'Signal Chain Architect',
      async round() {
        await newRoundBtn(); await sleep(T(500));
        if (!g('isPlaying')) await tap('#btnPlayPause');
        await sleep(T(rnd(2600, 3200)));
        const target = g('targetEffects').map(e => e.name);
        let order = [...target];
        if (!hit() && order.length > 1) { const a = Math.floor(Math.random() * (order.length - 1)); [order[a], order[a + 1]] = [order[a + 1], order[a]]; }
        await tap('#monitorUser'); await sleep(T(400));
        for (let i = 0; i < order.length; i++) {
          const k = g('paletteOrder').indexOf(order[i]);
          const block = document.querySelectorAll('#paletteRow .effect-block')[k];
          if (block) await click(block, 650);
          await sleep(T(250));
          const slot = document.querySelector(`#slotsRow .slot[data-idx="${i}"]`);
          if (slot) await click(slot, 650);
          await sleep(T(700));
        }
        await tap('#monitorTarget'); await sleep(T(1800));
        await tap('#monitorUser'); await sleep(T(1800));
        await click('#submitBtn', 700);
        await sleep(80); clearNext(); await sleep(T(3400));
      },
    },
    'chord-quiz': mc('Chord Quiz', 'currentChord.name', n => `.chord-btn[data-chord="${n}"]`, '.chord-btn', 'data-chord', 'replayChord'),
    'interval-master': mc('Interval Master', 'currentInterval', n => `.interval-btn[data-interval="${n}"]`, '.interval-btn', 'data-interval', 'replayInterval'),
    'scale-quiz': mc('Scale Quiz', 'currentScale.name', n => `[data-scale="${n}"]`, '[data-scale]', 'data-scale', 'replayScale'),
  };
  function mc(name, answerExpr, sel, allSel, attr, replayFn) {
    return {
      name,
      async round() {
        if (!live()) { const playBtn = [...document.querySelectorAll('button[onclick*="handlePlayBtn"], #playBtn, .btn-play')].find(b => b.offsetParent);
          if (playBtn) await tap(playBtn); else call('handlePlayBtn'); }
        await sleep(T(rnd(2600, 3400)));
        const rp = document.querySelector(`button[onclick*="${replayFn}"]`);
        if (rp && Math.random() < 0.6) { await tap(rp); await sleep(T(2600)); }
        const right = g(answerExpr);
        const opts = [...document.querySelectorAll(allSel)].map(b => b.getAttribute(attr)).filter(v => v && v !== right);
        const pick = hit() || !opts.length ? right : opts[Math.floor(Math.random() * opts.length)];
        await click(sel(pick), 800);
        await sleep(T(3200));
      },
    };
  }

  const slug = location.pathname.split('/').filter(Boolean)[0] || '';
  const game = GAMES[slug];

  // ── Panel ─────────────────────────────────────────────────────────────────
  const panel = document.createElement('div'); panel.id = 'ssbot-panel';
  panel.innerHTML = `
    <h4>Autoplay bot</h4>
    <div class="sub">${game ? game.name : 'This page isn’t a supported game'}</div>
    <label>Rounds <input type="number" id="ssb-rounds" min="0" max="200" value="${S.rounds}"></label>
    <label>Accuracy <input type="range" id="ssb-acc" min="0" max="100" value="${S.accuracy * 100}"><span id="ssb-accv">${Math.round(S.accuracy * 100)}%</span></label>
    <label>Pace <select id="ssb-pace"><option value="slow">Slow</option><option value="normal" selected>Normal</option><option value="fast">Fast</option></select></label>
    <label>Show cursor <input type="checkbox" id="ssb-cur" ${S.cursor ? 'checked' : ''}></label>
    <label>Auto-scroll <input type="checkbox" id="ssb-scroll" ${S.autoScroll ? 'checked' : ''}></label>
    <label>Hide panel while playing <input type="checkbox" id="ssb-hide" ${S.hidePanel ? 'checked' : ''}></label>
    <div class="row"><button class="go" id="ssb-go">Start</button><button id="ssb-close">Close</button></div>
    <div class="note">Pick your audio source first (e.g. Upload Folder). Starts after a 3 s delay so you can hit record. Esc stops. While it plays, the arrow keys still work: ← → seek, ↑ ↓ change track.</div>`;
  document.body.appendChild(panel);
  const read = () => {
    S.rounds = +$('#ssb-rounds').value; S.accuracy = +$('#ssb-acc').value / 100; S.pace = $('#ssb-pace').value;
    S.cursor = $('#ssb-cur').checked; S.autoScroll = $('#ssb-scroll').checked; S.hidePanel = $('#ssb-hide').checked;
  };
  $('#ssb-acc').oninput = () => { $('#ssb-accv').textContent = $('#ssb-acc').value + '%'; };
  $('#ssb-go').onclick = () => running ? stop() : start();
  $('#ssb-close').onclick = () => { stop(); panel.style.display = 'none'; };
  if (!game) $('#ssb-go').disabled = true;

  async function start() {
    if (!game || running) return;
    read(); running = true; stopFlag = false; $('#ssb-go').textContent = 'Stop';
    if (S.hidePanel) panel.style.display = 'none';
    try {
      await sleep(3000);
      if (S.cursor) { place(); showCur(true); }
      for (let i = 0; S.rounds === 0 || i < S.rounds; i++) { await game.round(); }
      await sleep(600);
    } catch (e) { if (e.message !== 'stopped') console.error('[SonicSandbox bot]', e); }
    running = false; stopFlag = false; showCur(false); $('#ssb-go').textContent = 'Start'; panel.style.display = '';
  }
  function stop() { if (running) stopFlag = true; }
  addEventListener('keydown', e => { if (e.key === 'Escape' && running) { e.stopImmediatePropagation(); stop(); } }, true);

  window.__ssBot = { start, stop, settings: S, isRunning: () => running, showPanel: () => { panel.style.display = ''; } };
})();
