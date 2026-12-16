// scoring.js — SonicSandbox weighted scoring engine
// Include before supabase-client.js in each game:
//   <script src="../scoring.js"></script>
//
// API:
//   ScoringEngine.multiplier(game, settings)   → float  e.g. 2.5  (1.0 if weighted disabled)
//   ScoringEngine.points(game, settings)        → int    e.g. 250  (base 100 × multiplier)
//   ScoringEngine.label(game, settings)         → string e.g. "×2.5" (reflects effective multiplier)
//   ScoringEngine.weightedEnabled()             → bool
//   ScoringEngine.setWeighted(bool)             → void   (persists to localStorage)
//
// For accuracy-based games (Freq Hunter, Spatial Specialist, Compressor, etc.) the caller
// should do: Math.round(rawScore * ScoringEngine.multiplier(game, settings))
//
// Saving: games pass { rawScore, settings } to SonicSandbox.saveScore(). The saved
// round_score is always rawScore × rawMultiplier (the weighted toggle only changes
// what is displayed in-game).
//
// VERSION is saved with every score (settings.v). v1 is archived at
// /archive/scoring/scoring-v1.js; rows with settings = NULL were scored with v1.
//
// Conventions: the easiest settings of every game are ×1.0. Games keep different
// ceilings on purpose. EQ Match at max (3 bands, 0 dB tier, ×6.4) is the hardest
// thing on the site and must stay the highest multiplier of any game.

window.ScoringEngine = (() => {

  const VERSION = 2;
  const LS_KEY = 'ss_weighted_scoring';

  // ── Multiplier tables ────────────────────────────────────────────────────────

  // Freq Quiz — three axes multiplied together:
  //   gainAmount (dB): smaller boost/cut = harder to detect
  //   numBands: active answer choices (min 2). More choices = lower guess rate.
  //     factor = 1 + 0.15 × log2(numBands / 2) → 2: 1.0, 4: 1.15, 6: 1.24, 9: 1.33
  //   direction: cuts are harder to hear than boosts; "both" adds uncertainty
  // Ceiling: ±2 dB · 9 bands · cut = ×3.8 (well below EQ Match's ×6.4)
  const FREQ_QUIZ     = { 12: 1.0, 9: 1.15, 6: 1.4, 4: 1.75, 3: 2.1, 2: 2.6 };
  const FREQ_QUIZ_DIR = { boost: 1.0, both: 1.05, cut: 1.1 };
  const FREQ_QUIZ_MIN_BANDS = 2;
  function choiceFactor(n, min) {
    if (!n || n <= min) return 1.0;
    return 1 + 0.15 * Math.log2(n / min);
  }

  // Level Logic — keyed by difficulty string, × direction
  // "Both" doubles the answer choices (4 → 8) and adds louder/quieter uncertainty
  const LEVEL_LOGIC     = { easy: 1.0, medium: 1.5, hard: 2.5, expert: 4.0 };
  const LEVEL_LOGIC_DIR = { up: 1.0, down: 1.0, both: 1.15 };

  // Quick Compress — keyed by tier name
  // Subtle compression is hardest; easy (20:1) is very obvious
  const QUICK_COMPRESS = { easy: 1.0, medium: 1.4, hard: 1.8, subtle: 2.5 };

  // Quick EQ — two independent axes, multiplied together
  const QUICK_EQ_DIFF  = { easy: 1.0, medium: 1.5, hard: 2.2 };
  const QUICK_EQ_BANDS = { 1: 1.0, 2: 1.3, 3: 1.6 };

  // Spatial Specialist — Width is less intuitive than panning
  const SPATIAL = { panning: 1.0, width: 1.3 };

  // Freq Hunter — Freq+Pan requires locating two axes simultaneously
  const FREQ_HUNTER = { freq: 1.0, pan: 1.2, freqpan: 1.8 };

  // Compressor — preset difficulties keyed by name; custom mode = 1.0 + 0.3 × numParams
  // (threshold, ratio, attack, release, knee, makeup → up to 6 params → max ×2.8 in custom)
  const COMPRESSOR = { easy: 1.0, medium: 1.4, hard: 1.8, pro: 2.2 };

  // EQ Match — two axes: gainThreshold (training tier) × numBands (filter count)
  // All tier (gainThreshold=-1) spans full 0–12 dB, mixing easy and hard rounds → ×2.0
  const EQ_MATCH_TIER  = { 10: 1.0, 8: 1.2, 6: 1.5, 4: 2.0, 2: 2.8, 0: 4.0, '-1': 2.0 };
  const EQ_MATCH_BANDS = { 1: 1.0, 2: 1.3, 3: 1.6 };

  // Reverb Master — keyed by difficulty (Pro = roomSize+decay+wet+preDelay)
  // Custom mode uses 1.0 + 0.3 × numParams formula (handled in rawMultiplier below)
  const REVERB = { easy: 1.0, medium: 1.4, hard: 1.8, pro: 2.2 };

  // Delay Master — base keyed by difficulty, plus per-param-count bonus
  // 1 param: +0  |  2 params: +0.3  |  3 params: +0.6
  const DELAY       = { easy: 1.0, medium: 1.5, hard: 2.0 };
  const DELAY_PARAMS = { 1: 0, 2: 0.3, 3: 0.6 };

  // Distortion Master — keyed by difficulty (Pro = drive+mix+type+tone)
  // Custom mode uses 1.0 + 0.3 × numParams formula (handled in rawMultiplier below)
  const DISTORTION = { easy: 1.0, medium: 1.4, hard: 1.8, pro: 2.2 };

  // Signal Chain Architect — two axes: difficulty × chainLength
  const SCA_DIFF  = { easy: 1.0, medium: 1.5, hard: 2.2 };
  const SCA_CHAIN = { 2: 1.0, 3: 1.3, 4: 1.6 };

  // ── Mobile iOS game tables ────────────────────────────────────────────────────

  // freq-quiz-ios — 3 levels only (Easy ±12, Medium ±6, Hard ±3)
  const FREQ_QUIZ_IOS = { 12: 1.0, 6: 1.5, 3: 2.5 };

  // freq-hunter-ios — same mode axis as desktop, plus bandpass Q as a second axis
  // Narrower Q = more isolated frequency window = harder to localize in spectral context
  const FREQ_HUNTER_IOS_MODE = { freq: 1.0, pan: 1.2, freqpan: 1.8 };
  const FREQ_HUNTER_IOS_Q    = { 1: 1.0, 2: 1.3, 4: 1.6 };  // Wide=1, Medium=2, Narrow=4

  // level-logic-ios / quick-compress-ios / quick-eq-ios / spatial-specialist-ios
  // — identical difficulty sets to desktop; reuse the same tables above.

  // ── Weighted toggle ──────────────────────────────────────────────────────────

  function weightedEnabled() {
    const stored = localStorage.getItem(LS_KEY);
    return stored === null ? true : stored === 'true';
  }

  function setWeighted(enabled) {
    localStorage.setItem(LS_KEY, enabled ? 'true' : 'false');
  }

  // ── Raw multiplier (always computed, ignores toggle) ─────────────────────────

  function rawMultiplier(game, settings = {}) {
    switch (game) {

      case 'freq-quiz': {
        const gm = FREQ_QUIZ[settings.gainAmount] ?? 1.0;
        const bm = choiceFactor(settings.numBands, FREQ_QUIZ_MIN_BANDS);
        const dm = FREQ_QUIZ_DIR[settings.direction] ?? 1.0;
        return gm * bm * dm;
      }

      case 'level-logic':
        return (LEVEL_LOGIC[settings.difficulty] ?? 1.0) * (LEVEL_LOGIC_DIR[settings.direction] ?? 1.0);

      case 'quick-compress':
        return QUICK_COMPRESS[settings.tier] ?? 1.0;

      case 'quick-eq': {
        const dm = QUICK_EQ_DIFF[settings.difficulty]  ?? 1.0;
        const bm = QUICK_EQ_BANDS[settings.numBands]   ?? 1.0;
        return dm * bm;
      }

      case 'spatial-specialist':
        return SPATIAL[settings.mode] ?? 1.0;

      case 'freq-hunter':
        return FREQ_HUNTER[settings.mode] ?? 1.0;

      case 'compressor':
        if (settings.difficulty === 'custom')
          return parseFloat((1.0 + 0.3 * (settings.numParams || 1)).toFixed(2));
        return COMPRESSOR[settings.difficulty] ?? 1.0;

      case 'eq-match': {
        const key = String(settings.gainThreshold);
        const tm  = EQ_MATCH_TIER[key] ?? 1.0;
        const bm  = EQ_MATCH_BANDS[settings.difficulty] ?? 1.0;
        return tm * bm;
      }

      case 'reverb-master':
        if (settings.difficulty === 'custom')
          return parseFloat((1.0 + 0.3 * (settings.numParams || 1)).toFixed(2));
        return REVERB[settings.difficulty] ?? 1.0;

      case 'delay-master': {
        const base   = DELAY[settings.difficulty] ?? 1.0;
        const pBonus = DELAY_PARAMS[settings.numParams] ?? 0;
        return base + pBonus;
      }

      case 'distortion-master':
        if (settings.difficulty === 'custom')
          return parseFloat((1.0 + 0.3 * (settings.numParams || 1)).toFixed(2));
        return DISTORTION[settings.difficulty] ?? 1.0;

      case 'signal-chain-architect': {
        const dm = SCA_DIFF[settings.difficulty]   ?? 1.0;
        const cm = SCA_CHAIN[settings.chainLength] ?? 1.0;
        return dm * cm;
      }

      // ── Music Theory games ────────────────────────────────────────────────────

      // Chord Quiz — keyed by difficulty; more chord types = harder = more points
      case 'chord-quiz': {
        const CHORD_QUIZ = { beginner: 1.0, intermediate: 1.5, advanced: 2.5 };
        return CHORD_QUIZ[settings.difficulty] ?? 1.0;
      }

      // Interval Master — interval set × how it's played.
      // Harmonic (both notes at once) is harder than melodic; descending melodic
      // is harder than ascending. Direction doesn't apply to harmonic playback.
      case 'interval-master': {
        const DIFF = { beginner: 1.0, intermediate: 1.6, advanced: 2.4 };
        const dm = DIFF[settings.difficulty] ?? 1.0;
        const pm = settings.playback === 'harmonic' ? 1.25
                 : settings.mode === 'descending'   ? 1.15 : 1.0;
        return dm * pm;
      }

      // Progression Detection — pool size: 4 → 6 → 8 progressions
      case 'progression-detection': {
        const DIFF = { beginner: 1.0, intermediate: 1.4, advanced: 1.9 };
        return DIFF[settings.difficulty] ?? 1.0;
      }

      // Scale Quiz — beginner is 2 choices (Major / Natural Minor); intermediate and
      // advanced show 4 choices from larger pools. Ascending + descending is harder.
      case 'scale-quiz': {
        const DIFF = { beginner: 1.0, intermediate: 1.6, advanced: 2.4 };
        const DIR  = { ascending: 1.0, both: 1.15 };
        return (DIFF[settings.difficulty] ?? 1.0) * (DIR[settings.direction] ?? 1.0);
      }

      // Scale Sight — name the key from a scale on the staff (4 choices).
      // Hardest enabled scale type sets the base; each extra type adds +0.15
      // because you also have to work out which type it is.
      case 'scale-sight': {
        const TYPE = { 'Major': 1.0, 'Natural Minor': 1.2, 'Harmonic Minor': 1.4, 'Melodic Minor': 1.4 };
        const types = Array.isArray(settings.types) && settings.types.length ? settings.types : ['Major'];
        const base  = Math.max(...types.map(t => TYPE[t] ?? 1.0));
        return base + 0.15 * (types.length - 1);
      }

      // Staff Specialist — notes mode: name single notes on both clefs (7 choices);
      // chords mode: read a stacked triad (4 choices), mixed major+minor is hardest
      case 'staff-specialist': {
        if (settings.mode !== 'chords') return 1.0;
        return settings.chordFilter === 'both' ? 1.6 : 1.3;
      }

      // ── Mobile iOS games ──────────────────────────────────────────────────────

      case 'freq-quiz-ios':
        return FREQ_QUIZ_IOS[settings.gainAmount] ?? 1.0;

      case 'freq-hunter-ios': {
        const mm = FREQ_HUNTER_IOS_MODE[settings.mode]    ?? 1.0;
        const qm = FREQ_HUNTER_IOS_Q[settings.qFactor]    ?? 1.0;
        return mm * qm;
      }

      case 'level-logic-ios':
        return LEVEL_LOGIC[settings.difficulty] ?? 1.0;

      case 'quick-compress-ios':
        return QUICK_COMPRESS[settings.tier] ?? 1.0;

      case 'quick-eq-ios': {
        const dm = QUICK_EQ_DIFF[settings.difficulty] ?? 1.0;
        const bm = QUICK_EQ_BANDS[settings.numBands]  ?? 1.0;
        return dm * bm;
      }

      case 'spatial-specialist-ios':
        return SPATIAL[settings.mode] ?? 1.0;

      default:
        return 1.0;
    }
  }

  // ── Public helpers ───────────────────────────────────────────────────────────

  // Effective multiplier — returns 1.0 when weighted scoring is disabled
  function multiplier(game, settings = {}) {
    if (!weightedEnabled()) return 1.0;
    return rawMultiplier(game, settings);
  }

  // Base points for a correct binary answer, weighted by difficulty
  function points(game, settings = {}) {
    return Math.round(100 * multiplier(game, settings));
  }

  // Format a multiplier float to a display string, always one decimal place
  function fmt(m) {
    return `×${m.toFixed(1)}`;
  }

  // Display string for the difficulty badge — always shows the RAW (difficulty-based)
  // multiplier so the badge always reflects current settings regardless of the toggle.
  function label(game, settings = {}) {
    return fmt(rawMultiplier(game, settings));
  }

  // Display string for the scoring engine (respects the weighted toggle).
  // Use this if you need to show the effective (post-toggle) multiplier.
  function effectiveLabel(game, settings = {}) {
    return fmt(multiplier(game, settings));
  }

  return { VERSION, multiplier, rawMultiplier, points, label, effectiveLabel, weightedEnabled, setWeighted };

})();
