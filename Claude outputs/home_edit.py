import re
p = 'index.html'
s = open(p, encoding='utf-8').read()

def sub(old, new, count=1):
    global s
    assert old in s, old[:60]
    s = s.replace(old, new, count)

# ── CSS ─────────────────────────────────────────────────────────────
s = re.sub(r'  \.hero-proof \{[^}]*\}\n', '', s)
s = re.sub(r'  \.viz-wrap \{[^}]*\}\n  \.viz-caption \{[^}]*\}\n', '', s)
s = re.sub(r'  \.game-row:hover \.game-arrow \{[^}]*\}\n', '', s)
s = re.sub(r'  \.game-arrow \{[^}]*\}\n', '', s)
s = re.sub(r'  \.more-name span \{[^}]*\}\n', '', s)

css_add = """
  /* ── Hero A/B ear test ────────────────────────────────── */
  .ab {
    border: 1px solid var(--border); border-radius: 10px;
    background: var(--surface); padding: 14px 16px;
    margin-bottom: 28px; max-width: 480px;
    display: flex; flex-direction: column; gap: 12px;
  }
  .ab-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 14px; color: var(--muted); }
  .ab button {
    font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
    border-radius: 6px; padding: 8px 14px;
    background: transparent; color: var(--text);
    border: 1px solid var(--border2); transition: background 0.15s, border-color 0.15s;
  }
  .ab button:hover { border-color: rgba(236,230,211,0.4); }
  .ab .ab-play { background: var(--text); color: var(--bg); border-color: var(--text); min-width: 76px; }
  .ab-switch { display: inline-flex; }
  .ab-switch .ab-opt { border-radius: 0; min-width: 44px; }
  .ab-switch .ab-opt:first-child { border-radius: 6px 0 0 6px; }
  .ab-switch .ab-opt:last-child  { border-radius: 0 6px 6px 0; margin-left: -1px; }
  .ab .ab-opt.active { background: var(--surface2); border-color: var(--accent); color: var(--accent); }
  .ab-hint { font-size: 13px; }
  .ab-guess .ab-g { padding: 6px 14px; }
  .ab-result { color: var(--text); }
  .ab-result button { padding: 4px 10px; font-size: 13px; font-weight: 500; margin-left: 6px; }

  /* ── Hero screenshot ──────────────────────────────────── */
  .shot { margin: 0; }
  .shot img {
    display: block; width: 100%; height: auto;
    border-radius: 10px; border: 1px solid var(--border);
  }
  .shot figcaption { font-size: 13px; color: var(--muted); margin-top: 10px; line-height: 1.5; }

  /* ── Personal note ────────────────────────────────────── */
  .note {
    width: 100%; max-width: 1180px;
    padding: 8px 28px 80px;
  }
  .note p {
    font-family: 'Gloock', Georgia, serif;
    font-size: 24px; line-height: 1.4; color: var(--text);
    max-width: 620px;
  }
  .note .note-sig {
    font-family: 'DM Sans', sans-serif; font-size: 14px;
    color: var(--muted); margin-top: 10px;
  }
  @media (max-width: 600px) { .note { padding: 0 20px 56px; } .note p { font-size: 20px; } }
"""
idx = s.index('</style>')
s = s[:idx] + css_add + s[idx:]

# ── Hero ────────────────────────────────────────────────────────────
a = s.index('    <h1 class="hero-title">')
b = s.index('</section>', a)
hero = '''    <h1 class="hero-title">Can you hear a 3&nbsp;dB boost at 4&nbsp;kHz?</h1>
    <p class="hero-sub">Short games that teach you to hear EQ, compression, reverb, and stereo space, plus chords, intervals, and scales.</p>
    <div class="ab" id="abTest">
      <div class="ab-row">
        <button type="button" class="ab-play" id="abPlay">Play</button>
        <div class="ab-switch" role="group" aria-label="Version">
          <button type="button" class="ab-opt active" data-v="A" aria-pressed="true">A</button>
          <button type="button" class="ab-opt" data-v="B" aria-pressed="false">B</button>
        </div>
        <span class="ab-hint">Flip between A and B while it plays.</span>
      </div>
      <div class="ab-row ab-guess">
        <span>Which one has the boost?</span>
        <button type="button" class="ab-g" data-g="A">A</button>
        <button type="button" class="ab-g" data-g="B">B</button>
        <span class="ab-result" id="abResult" aria-live="polite"></span>
      </div>
    </div>
    <div class="hero-ctas">
      <a class="cta-primary" href="/freq-quiz/">Start training</a>
      <a class="cta-secondary" href="/games/">Browse all games</a>
    </div>
  </div>
  <div class="hero-right">
    <figure class="shot">
      <img src="/images/eq-match-round.jpg" width="1400" height="696"
           alt="A round of EQ Match: two boosted bands placed close to the dashed hidden target curve">
      <figcaption>A round of EQ Match. The dashed line is the hidden target, the solid line is my guess. 81/100.</figcaption>
    </figure>
  </div>
'''
s = s[:a] + hero + s[b:]

# ── Game rows / cards ───────────────────────────────────────────────
s = re.sub(r'\n\s*<span class="game-arrow">→</span>', '', s)
s = s.replace(' <span>→</span></div>', '</div>')
sub('Hear a gain change — up or down, and how much.', 'Hear a gain change. Was it up or down, and by how much?')

# ── Personal note after the More row ────────────────────────────────
m = s.index('<section class="more">')
e = s.index('</section>', m) + len('</section>')
note = '''

<!-- Personal note -->
<section class="note">
  <p>Built by me, for fun. I&rsquo;m a bedroom producer and DJ who wanted to better train my ears.</p>
  <p class="note-sig">Zach</p>
</section>'''
s = s[:e] + note + s[e:]

# ── A/B script ──────────────────────────────────────────────────────
js = '''
  // ── Hero A/B: 3 dB peak at 4 kHz on a short loop ─────────
  (() => {
    const playBtn = document.getElementById('abPlay');
    const opts    = document.querySelectorAll('.ab-opt');
    const guesses = document.querySelectorAll('.ab-g');
    const result  = document.getElementById('abResult');
    let ctx, buf, src, peq, cur = 'A', playing = false, busy = false;
    let boosted = Math.random() < 0.5 ? 'A' : 'B';

    const applyGain = () => {
      if (peq) peq.gain.setTargetAtTime(cur === boosted ? 3 : 0, ctx.currentTime, 0.008);
    };

    async function start() {
      if (busy) return; busy = true;
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') await ctx.resume();
        if (!buf) {
          playBtn.textContent = 'Loading';
          const r = await fetch('/samples/home-ab-loop.mp3');
          buf = await ctx.decodeAudioData(await r.arrayBuffer());
        }
        peq = ctx.createBiquadFilter();
        peq.type = 'peaking'; peq.frequency.value = 4000; peq.Q.value = 1;
        peq.gain.value = cur === boosted ? 3 : 0;
        const out = ctx.createGain(); out.gain.value = 0.8;
        src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        src.loopStart = 0; src.loopEnd = Math.min(16, buf.duration);
        src.connect(peq).connect(out).connect(ctx.destination);
        src.start();
        playing = true; playBtn.textContent = 'Stop';
      } catch (err) {
        playBtn.textContent = 'Play';
        result.textContent = 'Audio could not start in this browser.';
      }
      busy = false;
    }
    function stop() {
      if (src) { try { src.stop(); } catch (e) {} src = null; }
      playing = false; playBtn.textContent = 'Play';
    }

    playBtn.addEventListener('click', () => playing ? stop() : start());
    opts.forEach(b => b.addEventListener('click', () => {
      cur = b.dataset.v;
      opts.forEach(o => { o.classList.toggle('active', o === b); o.setAttribute('aria-pressed', o === b); });
      applyGain();
    }));
    guesses.forEach(g => g.addEventListener('click', () => {
      const right = g.dataset.g === boosted;
      result.innerHTML = (right ? 'Yes, it was ' : 'Not quite, it was ') + boosted + '.'
        + ' <button type="button" id="abAgain">Again</button>';
      document.getElementById('abAgain').addEventListener('click', () => {
        boosted = Math.random() < 0.5 ? 'A' : 'B';
        result.textContent = '';
        applyGain();
      });
    }));
  })();
'''
k = s.rindex('</script>')
s = s[:k] + js + s[k:]

open(p, 'w', encoding='utf-8').write(s)

# ── theme.css: title size for the longer headline, drop unused rule ─
t = open('theme.css', encoding='utf-8').read()
t = t.replace('font-size: clamp(38px, 5.2vw, 62px)', 'font-size: clamp(34px, 4.4vw, 54px)')
t = re.sub(r"\.hero-proof \{[^}]*\}\n", '', t)
open('theme.css', 'w', encoding='utf-8').write(t)
print('ok')
