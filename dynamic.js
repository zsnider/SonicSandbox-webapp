/*
 * SonicSandbox — Dynamic mode
 * ===========================
 * Adaptive difficulty. A player starts at Level 1 (the easiest settings) and
 * plays rounds of a few questions. A strong round moves them up a level, a
 * weak one moves them down. Their level is their skill number for that game.
 *
 *   /<game>/?dynamic=1     a game in Dynamic mode
 *
 * Each game page calls DynamicTraining.attach({...}) with an adapter (bottom
 * of the game's index.html). The adapter's apply(params) receives the level's
 * params. Ladders, round rules and level descriptions live here in LADDERS so
 * every game is tuned in one place.
 *
 * Adding a game: add a ladder to LADDERS and give its page an adapter.
 *
 * Progress is saved in localStorage and, for signed-in players, in the
 * Supabase table dynamic_progress (one row per user + game). On load the newer
 * of the two wins, so a player picks up where they left off on any device.
 * The total number of levels is never shown to players.
 * Uses the overlay/HUD styles from /demo-kit.js (load it first).
 */
(function () {
  'use strict';

  const { injectCSS, setAccentVars, esc } = window.DemoKit;

  const KEY = 'ss_dynamic_v1';
  const HISTORY_MAX = 100;

  // ── Ladders ─────────────────────────────────────────────────────────────
  // Each level changes ONE thing from the level below (more choices, or a
  // subtler change, or less certainty about direction).
  //   rounds:   questions per round
  //   rule / upHint: text for the intro and result cards
  //   up(r):    true → level up      r = { correct, total, avg }
  //   down(r):  true → level down    (avg = mean raw score 0–100, for accuracy games)
  //   levels:   [{ params, chips: [...shown in HUD/intro], unlock: 'what changed' }]

  const fqHz = f => (f >= 1000 ? (f / 1000) + 'k' : String(f));
  const fqLevel = (freqs, gain, direction, unlock) => ({
    params: { freqs, gain, direction },
    chips: [
      `${freqs.length} bands: ${freqs.map(fqHz).join(', ')}`,
      direction === 'boost' ? `+${gain} dB boost` : direction === 'cut' ? `−${gain} dB cut` : `±${gain} dB boost or cut`,
    ],
    unlock,
  });
  const ALL9 = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

  // Level Logic — 4 answer choices (8 with up + down). Rounds of 5.
  const LL_STEPS = { easy: '3, 6, 9 or 12 dB', medium: '2, 3, 6 or 9 dB', hard: '1, 2, 3 or 6 dB', expert: '0.5, 1, 2 or 3 dB' };
  const llLevel = (difficulty, direction, unlock) => ({
    params: { difficulty, direction },
    chips: [direction === 'up' ? 'B is louder' : 'B is louder or quieter', LL_STEPS[difficulty]],
    unlock,
  });

  // Quick EQ — 2 choices. Rounds of 8.
  const QE_GAIN = { easy: '±9–14 dB bands', medium: '±5–9 dB bands', hard: '±3–6 dB bands' };
  const qeLevel = (difficulty, numBands, unlock) => ({
    params: { difficulty, numBands },
    chips: [numBands === 1 ? '1 band' : `${numBands} bands`, QE_GAIN[difficulty]],
    unlock,
  });

  // Quick Compress — 2 choices. Rounds of 8.
  const qcLevel = (tier, ratio, thresh, unlock) => ({
    params: { tier },
    chips: [`Ratio ${ratio}:1`, `Threshold −${thresh} dB`],
    unlock,
  });


  // ── Accuracy games ──────────────────────────────────────────────────────
  // Each answer scores 0–100 (the game's own error curve). A round passes on
  // its AVERAGE. A level may raise the bar with `pass` (default 70 / 80).
  const passChip = n => `Level up at ${n}+ average`;
  const avgRules = (defPass, down, rounds) => ({
    rounds, metric: 'avg',
    up:   (r, lv) => r.avg >= (lv.pass || defPass),
    down: r => r.avg < down,
    rule:   lv => `Average ${lv.pass || defPass} or better over ${rounds} answers to level up. Under ${down} and you drop a level.`,
    upHint: lv => `Average ${lv.pass || defPass} or better to level up.`,
  });

  // Freq Hunter — Q fixed at Medium (Q2)
  const FH_MODE = { freq: 'Frequency only', pan: 'Pan only', freqpan: 'Frequency + pan' };
  const fhLevel = (mode, pass, unlock) => ({ params: { mode, q: 2 }, pass, chips: [FH_MODE[mode], passChip(pass)], unlock });

  // Spatial Specialist — only two modes, so levels mostly raise the bar
  const SP_MODE = { panning: 'Panning', width: 'Stereo width' };
  const spLevel = (mode, pass, unlock) => ({ params: { mode }, pass, chips: [SP_MODE[mode], passChip(pass)], unlock });

  // EQ Match
  const EQ_TIER = { 10: '10–12 dB', 8: '8–10 dB', 6: '6–8 dB', 4: '4–6 dB', 2: '2–4 dB', 0: '0–2 dB' };
  const EQ_TYPES = { peak: ['peaking'], shelf: ['peaking', 'lowshelf', 'highshelf'],
                     all: ['peaking', 'lowshelf', 'highshelf', 'lowpass', 'highpass', 'notch'] };
  const EQ_TYPES_LBL = { peak: 'Peaks', shelf: 'Peaks + shelves', all: 'All filter types' };
  const eqLevel = (o, unlock) => {
    const p = Object.assign({ bands: 1, tier: 10, dir: 'boost', types: 'peak', range: 'mid', q: 'wide' }, o);
    const gain = p.dir === 'boost' ? `Boost ${EQ_TIER[p.tier]}` : p.dir === 'cut' ? `Cut ${EQ_TIER[p.tier]}` : `Boost or cut ${EQ_TIER[p.tier]}`;
    return {
      params: { bands: p.bands, tier: p.tier, dir: p.dir, types: EQ_TYPES[p.types],
                range: p.range === 'mid' ? [100, 10000] : [20, 20000], q: p.q },
      chips: [p.bands === 1 ? '1 band' : `${p.bands} bands`, EQ_TYPES_LBL[p.types] + (p.q === 'wide' ? ' (wide)' : ''),
              gain, p.range === 'mid' ? '100 Hz–10 kHz' : '20 Hz–20 kHz'],
      unlock,
    };
  };

  // Compressor — only threshold, ratio and knee change the scored curve
  const coLevel = (active, ranges, chips, unlock) => ({ params: { active, ...ranges }, chips, unlock });

  // Signal Chain Architect
  const SCA_DIFF = { easy: 'Heavy settings', medium: 'Moderate settings', hard: 'Subtle settings' };
  const scaLevel = (difficulty, chain, unlock) => ({ params: { difficulty, chain }, chips: [`${chain} effects`, SCA_DIFF[difficulty]], unlock });

  // Reverb / Distortion — parameter sets; Delay — parameters × range width
  const pLevel = (difficulty, active, chips, unlock) => ({ params: { difficulty, active }, chips, unlock });

  // ── Music theory ────────────────────────────────────────────────────────
  // Quiz games: rounds of 5, 4+ right to level up, 1 or fewer to drop.
  // Levels may use a custom answer pool; `tier` is the game's difficulty
  // setting used for scoring (the pool replaces that tier's list on this page).
  const QUIZ5 = {
    rounds: 5,
    up:   r => r.correct >= 4,
    down: r => r.correct <= 1,
    rule: 'Get 4 of 5 right to level up. Get 1 or fewer right and you drop a level.',
    upHint: 'Get 4 of 5 right to level up.',
  };
  const poolLevel = (tier, pool, extra, chips, unlock) => ({ params: { tier, pool, ...extra }, chips, unlock });

  const CQ_TRIADS = ['Major', 'Minor', 'Diminished', 'Augmented'];
  const CQ_SEVENTHS = ['Major', 'Minor', 'Dominant 7', 'Major 7', 'Minor 7'];
  const CQ_ALL = ['Major', 'Minor', 'Dominant 7', 'Major 7', 'Minor 7', 'Diminished', 'Augmented', 'Sus2', 'Sus4'];

  const IM_BASIC = ['Major 2nd', 'Perfect 4th', 'Perfect 5th', 'Octave'];
  const IM_THIRDS = ['Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Perfect 5th', 'Octave'];
  const IM_MID = ['Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Octave'];
  const IM_ALL = ['Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave'];
  const imLevel = (tier, pool, how, unlock) => ({
    params: { tier, pool, playback: how === 'harmonic' ? 'harmonic' : 'melodic', mode: how === 'descending' ? 'descending' : 'ascending' },
    chips: [`${pool.length} intervals`, { ascending: 'Melodic, ascending', descending: 'Melodic, descending', harmonic: 'Harmonic (together)' }[how]],
    unlock,
  });

  const SQ_ALL = ['Major', 'Natural Minor', 'Harmonic Minor', 'Melodic Minor', 'Major Pentatonic', 'Minor Pentatonic',
                  'Blues', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Locrian', 'Whole Tone'];
  const SQ_MODES = ['Major', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Natural Minor', 'Locrian'];
  const sqLevel = (tier, pool, direction, label, unlock) => ({
    params: { tier, pool, direction },
    chips: [label, direction === 'both' ? 'Up and down' : 'Ascending'],
    unlock,
  });

  const ssLevel = (types, unlock) => ({ params: { types }, chips: [types.length === 4 ? 'All four scale types' : types.join(' + '), 'Name the key'], unlock });

  const stLevel = (mode, sub, chips, unlock) => ({ params: { mode, sub }, chips, unlock });

  // Two-choice games: a guesser gets 50%, so use longer rounds.
  // Up: 6+ of 8 (a pure guesser passes ~14% of rounds). Down: 3 or fewer.
  const TWO_CHOICE = {
    rounds: 8,
    up:   r => r.correct >= 6,
    down: r => r.correct <= 3,
    rule: 'Get 6 of 8 right to level up. Get 3 or fewer right and you drop a level.',
    upHint: 'Get 6 of 8 right to level up.',
  };

  const LADDERS = {
    'freq-quiz': {
      name: 'Freq Quiz', accent: '#4fa3a5', accent2: '#7fc6c4',
      rounds: 5,
      up:   r => r.correct >= 4,
      down: r => r.correct <= 1,
      rule: 'Get 4 of 5 right to level up. Get 1 or fewer right and you drop a level.',
      upHint: 'Get 4 of 5 right to level up.',
      levels: [
        fqLevel([125, 1000, 8000],               12, 'boost', 'Three bands, far apart, with a big boost.'),
        fqLevel([125, 500, 2000, 8000],          12, 'boost', '500 Hz and 2 kHz added.'),
        fqLevel([63, 250, 1000, 4000, 16000],    12, 'boost', 'Five bands, now reaching 63 Hz and 16 kHz.'),
        fqLevel([63, 250, 1000, 4000, 16000],     9, 'boost', 'Smaller boost: +9 dB.'),
        fqLevel([125, 250, 500, 1000, 2000, 4000, 8000], 9, 'boost', 'Seven bands, one octave apart.'),
        fqLevel(ALL9,                             9, 'boost', 'All nine bands.'),
        fqLevel(ALL9,                             9, 'both',  'Boosts and cuts: the band may be cut instead.'),
        fqLevel(ALL9,                             6, 'both',  'Smaller change: ±6 dB.'),
        fqLevel(ALL9,                             4, 'both',  'Subtle: ±4 dB.'),
        fqLevel(ALL9,                             3, 'both',  'Very subtle: ±3 dB.'),
        fqLevel(ALL9,                             2, 'both',  'Expert: ±2 dB.'),
        fqLevel(ALL9,                             2, 'cut',   'Cuts only at −2 dB: the hardest to hear.'),
      ],
    },

    'level-logic': {
      name: 'Level Logic', accent: '#d6a232', accent2: '#e9c26b',
      rounds: 5,
      up:   r => r.correct >= 4,
      down: r => r.correct <= 1,
      rule: 'Get 4 of 5 right to level up. Get 1 or fewer right and you drop a level.',
      upHint: 'Get 4 of 5 right to level up.',
      levels: [
        llLevel('easy',   'up',   'B is always louder. Name how many dB.'),
        llLevel('easy',   'both', 'B can now be quieter than A, too.'),
        llLevel('medium', 'up',   'Smaller steps (2–9 dB). B is louder.'),
        llLevel('medium', 'both', 'Smaller steps, louder or quieter.'),
        llLevel('hard',   'up',   'Small steps (1–6 dB). B is louder.'),
        llLevel('hard',   'both', 'Small steps, louder or quieter.'),
        llLevel('expert', 'up',   'Tiny steps, down to 0.5 dB. B is louder.'),
        llLevel('expert', 'both', 'Tiny steps, louder or quieter.'),
      ],
    },

    'quick-eq': {
      name: 'Quick EQ', accent: '#7c8fb0', accent2: '#a3b3cd',
      ...TWO_CHOICE,
      levels: [
        qeLevel('easy',   1, 'One big EQ band. Pick the curve you hear.'),
        qeLevel('easy',   2, 'Two bands in each curve.'),
        qeLevel('medium', 1, 'Smaller boosts and cuts (±5–9 dB), one band.'),
        qeLevel('medium', 2, 'Smaller boosts and cuts, two bands.'),
        qeLevel('hard',   1, 'Subtle boosts and cuts (±3–6 dB), one band.'),
        qeLevel('hard',   2, 'Subtle, two bands.'),
        qeLevel('hard',   3, 'Subtle, three bands.'),
      ],
    },

    'quick-compress': {
      name: 'Quick Compress', accent: '#7fae7a', accent2: '#a6cb9f',
      ...TWO_CHOICE,
      levels: [
        qcLevel('easy',   20,  30, 'Heavy compression. Pick the compressed version.'),
        qcLevel('medium', 8,   24, 'Medium compression: 8:1.'),
        qcLevel('hard',   4,   18, 'Lighter compression: 4:1.'),
        qcLevel('subtle', 2.5, 14, 'Subtle compression: 2.5:1.'),
      ],
    },

    'freq-hunter': {
      name: 'Freq Hunter', accent: '#5bab94', accent2: '#8acbb5',
      ...avgRules(70, 40, 5),
      levels: [
        fhLevel('freq',    70, 'Find the frequency of the slice (up and down only).'),
        fhLevel('pan',     70, 'Now find where it sits left to right.'),
        fhLevel('freqpan', 70, 'Both at once: frequency and pan.'),
        fhLevel('freqpan', 80, 'Same game, higher bar: average 80+.'),
        fhLevel('freqpan', 88, 'Pinpoint: average 88+.'),
      ],
    },

    'spatial-specialist': {
      name: 'Spatial Specialist', accent: '#8f7fc0', accent2: '#b4a8dc',
      ...avgRules(70, 40, 5),
      levels: [
        spLevel('panning', 70, 'Place the sound between left and right.'),
        spLevel('panning', 80, 'Tighter panning: average 80+.'),
        spLevel('width',   70, 'Now judge stereo width, from mono to wide.'),
        spLevel('width',   80, 'Tighter width: average 80+.'),
        spLevel('panning', 90, 'Precise panning: average 90+.'),
        spLevel('width',   90, 'Precise width: average 90+.'),
      ],
    },

    'eq-match': {
      name: 'EQ Match', accent: '#5ea97d', accent2: '#8cc8a2',
      ...avgRules(80, 50, 3),
      levels: [
        eqLevel({},                                              'One wide peak boost. Drag your EQ to match it.'),
        eqLevel({ dir: 'cut' },                                  'Cuts instead of boosts.'),
        eqLevel({ dir: 'both' },                                 'Boost or cut: you won’t know which.'),
        eqLevel({ dir: 'both', types: 'shelf' },                 'Low and high shelves join the peaks.'),
        eqLevel({ dir: 'both', types: 'shelf', tier: 8 },        'Smaller changes: 8–10 dB.'),
        eqLevel({ dir: 'both', types: 'shelf', tier: 8, range: 'full' }, 'Full range: 20 Hz to 20 kHz.'),
        eqLevel({ dir: 'both', types: 'shelf', tier: 8, range: 'full', bands: 2 }, 'Two bands to match.'),
        eqLevel({ dir: 'both', types: 'shelf', tier: 6, range: 'full', bands: 2 }, 'Smaller changes: 6–8 dB.'),
        eqLevel({ dir: 'both', types: 'all', tier: 6, range: 'full', bands: 2 },   'High-pass, low-pass and notch filters join in.'),
        eqLevel({ dir: 'both', types: 'all', tier: 6, range: 'full', bands: 2, q: 'game' }, 'Narrower peaks.'),
        eqLevel({ dir: 'both', types: 'all', tier: 4, range: 'full', bands: 2, q: 'game' }, 'Subtle: 4–6 dB.'),
        eqLevel({ dir: 'both', types: 'all', tier: 4, range: 'full', bands: 3, q: 'game' }, 'Three bands to match.'),
        eqLevel({ dir: 'both', types: 'all', tier: 2, range: 'full', bands: 3, q: 'game' }, 'Very subtle: 2–4 dB.'),
        eqLevel({ dir: 'both', types: 'all', tier: 0, range: 'full', bands: 3, q: 'game' }, 'Legend: 0–2 dB.'),
      ],
    },

    'compressor': {
      name: 'Compressor', accent: '#e0855a', accent2: '#eca784',
      ...avgRules(80, 50, 3),
      levels: [
        coLevel(['threshold'],                  { threshold: [-40, -10], ratio: [4, 20] },  ['Match: threshold', 'Ratio 4:1 or higher'], 'Find the threshold. The ratio is strong, so it’s easy to hear.'),
        coLevel(['ratio'],                      { threshold: [-40, -20], ratio: [1.5, 20] }, ['Match: ratio', 'Threshold −40 to −20 dB'], 'Find the ratio. Everything else already matches.'),
        coLevel(['knee'],                       { threshold: [-40, -20], ratio: [4, 20] },  ['Match: knee', 'Ratio 4:1 or higher'], 'Find the knee: a hard corner or a soft, gradual one.'),
        coLevel(['threshold', 'ratio'],         { threshold: [-40, -10], ratio: [2, 20] },  ['Match: threshold + ratio', 'Threshold −40 to −10 dB'], 'Threshold and ratio together.'),
        coLevel(['threshold', 'ratio'],         { threshold: [-60, 0],   ratio: [1.5, 20] }, ['Match: threshold + ratio', 'Full ranges'], 'Full ranges: gentle ratios and extreme thresholds.'),
        coLevel(['threshold', 'ratio', 'knee'], { threshold: [-60, 0],   ratio: [1.5, 20] }, ['Match: threshold + ratio + knee', 'Full ranges'], 'The knee joins in: hard or soft corners.'),
      ],
    },

    // Signal Chain Architect — put 2–4 effects in the order you hear.
    // Each answer scores the share of slots in the right place (0–100).
    'signal-chain-architect': {
      name: 'Signal Chain Architect', accent: '#8aa64a', accent2: '#adc672',
      ...avgRules(80, 40, 6),
      levels: [
        scaLevel('easy',   2, 'Two effects, set heavy so they’re easy to hear. Which comes first?'),
        scaLevel('easy',   3, 'Three effects in the chain.'),
        scaLevel('medium', 2, 'Moderate settings, two effects.'),
        scaLevel('medium', 3, 'Moderate settings, three effects.'),
        scaLevel('hard',   2, 'Subtle settings, two effects.'),
        scaLevel('hard',   3, 'Subtle settings, three effects.'),
        scaLevel('hard',   4, 'Subtle settings, all four effects.'),
      ],
    },

    // ── Music theory ──
    'chord-quiz': {
      name: 'Chord Quiz', accent: '#e07b62', accent2: '#eca08b',
      ...QUIZ5,
      levels: [
        poolLevel('beginner',     ['Major', 'Minor'], {}, ['Major or minor'], 'Major or minor: the first chord skill.'),
        poolLevel('intermediate', CQ_TRIADS, {}, ['All four triads'], 'Diminished and augmented join in.'),
        poolLevel('intermediate', [...CQ_TRIADS, 'Sus2', 'Sus4'], {}, ['Triads + sus chords'], 'Sus2 and sus4: no third at all.'),
        poolLevel('intermediate', CQ_SEVENTHS, {}, ['Seventh chords'], 'Seventh chords: dominant 7, major 7, minor 7.'),
        poolLevel('advanced',     CQ_ALL, {}, ['All 9 chord types'], 'Everything: triads, sus and sevenths.'),
      ],
    },

    'interval-master': {
      name: 'Interval Master', accent: '#3f8a85', accent2: '#6db7b1',
      ...QUIZ5,
      levels: [
        imLevel('beginner',     IM_BASIC,  'ascending',  'Four wide, clear intervals, low note first.'),
        imLevel('intermediate', IM_THIRDS, 'ascending',  'Minor and major thirds join in.'),
        imLevel('intermediate', IM_MID,    'ascending',  'Sixths and the minor seventh join in.'),
        imLevel('intermediate', IM_MID,    'descending', 'Descending: high note first.'),
        imLevel('intermediate', IM_MID,    'harmonic',   'Harmonic: both notes at once.'),
        imLevel('advanced',     IM_ALL,    'ascending',  'All 13, including the tritone and minor 2nd.'),
        imLevel('advanced',     IM_ALL,    'descending', 'All 13, descending.'),
        imLevel('advanced',     IM_ALL,    'harmonic',   'All 13, played together.'),
      ],
    },

    'progression-detection': {
      name: 'Progression Detection', accent: '#e07b62', accent2: '#eca08b',
      ...QUIZ5,
      levels: [
        poolLevel('beginner',     null, { from: 'beginner', count: 4 },     ['4 pop progressions'], 'Four of the most common pop progressions.'),
        poolLevel('intermediate', null, { from: 'intermediate', count: 5 }, ['5 progressions', 'Adds I–ii–V–I'], 'The ii–V–I joins in.'),
        poolLevel('intermediate', null, { from: 'intermediate', count: 6 }, ['6 progressions'], 'I–IV–vi–V joins in.'),
        poolLevel('advanced',     null, { from: 'advanced', count: 7 },     ['7 progressions', 'First minor key'], 'A minor-key progression joins in.'),
        poolLevel('advanced',     null, { from: 'advanced', count: 8 },     ['8 progressions'], 'All eight, major and minor keys.'),
      ],
    },

    'scale-quiz': {
      name: 'Scale Quiz', accent: '#3f8f8a', accent2: '#70bab4',
      ...QUIZ5,
      levels: [
        sqLevel('beginner',     ['Major', 'Natural Minor'], 'ascending', 'Major or natural minor', 'Major or natural minor.'),
        sqLevel('beginner',     ['Major', 'Natural Minor'], 'both',      'Major or natural minor', 'The scale now plays up and back down.'),
        sqLevel('intermediate', ['Major', 'Natural Minor', 'Harmonic Minor', 'Melodic Minor'], 'ascending', 'Major + 3 minors', 'Harmonic and melodic minor join in.'),
        sqLevel('intermediate', ['Major', 'Natural Minor', 'Harmonic Minor', 'Melodic Minor', 'Major Pentatonic', 'Minor Pentatonic'], 'ascending', '6 scales, + pentatonics', 'Pentatonic scales join in.'),
        sqLevel('advanced',     SQ_MODES, 'ascending', 'The 7 modes', 'The seven modes, from Lydian to Locrian.'),
        sqLevel('advanced',     SQ_ALL,   'ascending', 'All 13 scales', 'All 13, including blues and whole tone.'),
        sqLevel('advanced',     SQ_ALL,   'both',      'All 13 scales', 'All 13, up and back down.'),
      ],
    },

    'scale-sight': {
      name: 'Scale Sight', accent: '#5b74a8', accent2: '#8ea0c8',
      ...QUIZ5,
      levels: [
        ssLevel(['Major'], 'Name the major key from the scale on the staff.'),
        ssLevel(['Natural Minor'], 'Natural minor keys.'),
        ssLevel(['Major', 'Natural Minor'], 'Major or minor: you’ll have to tell which.'),
        ssLevel(['Harmonic Minor'], 'Harmonic minor, with its raised seventh.'),
        ssLevel(['Melodic Minor'], 'Melodic minor, with raised sixth and seventh.'),
        ssLevel(['Major', 'Natural Minor', 'Harmonic Minor', 'Melodic Minor'], 'All four scale types.'),
      ],
    },

    'staff-specialist': {
      name: 'Staff Specialist', accent: '#8a72b0', accent2: '#ad9bd0',
      ...QUIZ5,
      levels: [
        stLevel('notes',  'treble', ['Notes', 'Treble clef'], 'Name notes on the treble clef.'),
        stLevel('notes',  'bass',   ['Notes', 'Bass clef'],   'Now the bass clef.'),
        stLevel('notes',  'both',   ['Notes', 'Both clefs'],  'Both clefs, mixed.'),
        stLevel('chords', 'major',  ['Chords', 'Major'],      'Read stacked major triads.'),
        stLevel('chords', 'minor',  ['Chords', 'Minor'],      'Minor triads.'),
        stLevel('chords', 'both',   ['Chords', 'Major + minor'], 'Major or minor: read every note.'),
      ],
    },

    'reverb-master': {
      name: 'Reverb Master', accent: '#9a6fa8', accent2: '#bf9bcb',
      ...avgRules(80, 50, 3),
      levels: [
        pLevel('easy',   null, ['Match: room size'], 'Match the room size.'),
        pLevel('medium', null, ['Match: room size + decay'], 'Decay time joins in.'),
        pLevel('hard',   null, ['Match: room size + decay + wet/dry'], 'Wet/dry mix joins in.'),
        pLevel('pro',    null, ['Match: 4 settings (+ pre-delay)'], 'Pre-delay joins in.'),
        pLevel('custom', ['roomSize', 'decay', 'wet', 'preDelay', 'damping'], ['Match: all 5 settings (+ damping)'], 'All five, including damping.'),
      ],
    },

    'delay-master': {
      name: 'Delay Master', accent: '#3f8f86', accent2: '#6fbab0',
      ...avgRules(80, 50, 3),
      levels: [
        pLevel('easy',   ['delayTime'],                   ['Match: delay time', 'Easy ranges'], 'Match the delay time.'),
        pLevel('easy',   ['delayTime', 'feedback'],       ['Match: time + feedback', 'Easy ranges'], 'Feedback joins in.'),
        pLevel('medium', ['delayTime', 'feedback'],       ['Match: time + feedback', 'Medium ranges'], 'Wider ranges.'),
        pLevel('medium', ['delayTime', 'feedback', 'wet'], ['Match: time + feedback + wet/dry', 'Medium ranges'], 'Wet/dry mix joins in.'),
        pLevel('hard',   ['delayTime', 'feedback', 'wet'], ['Match: time + feedback + wet/dry', 'Full ranges'], 'Full ranges: from slapback to long, dense repeats.'),
      ],
    },

    'distortion-master': {
      name: 'Distortion Master', accent: '#cf5a3c', accent2: '#e8826a',
      ...avgRules(80, 50, 3),
      levels: [
        pLevel('easy',   null, ['Match: drive'], 'Match the drive.'),
        pLevel('medium', null, ['Match: drive + wet/dry'], 'Wet/dry mix joins in.'),
        pLevel('hard',   null, ['Match: drive + wet/dry + type'], 'The distortion type joins in.'),
        pLevel('pro',    null, ['Match: all 4 settings (+ tone)'], 'Tone joins in.'),
      ],
    },
  };

  // ── Storage (local; one entry per game) ─────────────────────────────────
  function loadAll() {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object' || !s.games) s = { games: {} };
    return s;
  }
  function saveAll(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function clampLevel(gameId, n) {
    const L = LADDERS[gameId], max = L ? L.levels.length : 1;
    return Math.min(max, Math.max(1, Math.round(n || 1)));
  }
  // { level, best, rounds, history, updated (ms), uid (owner's user id, or null for a guest) }
  function progress(gameId) {
    const g = loadAll().games[gameId] || {};
    const level = clampLevel(gameId, g.level);
    return { level, best: Math.max(level, clampLevel(gameId, g.best)), rounds: g.rounds || 0,
             history: g.history || [], updated: g.updated || 0, uid: g.uid || null };
  }
  function setProgress(gameId, p) {
    const s = loadAll();
    s.games[gameId] = { level: p.level, best: p.best, rounds: p.rounds, history: (p.history || []).slice(-HISTORY_MAX),
                        updated: p.updated ?? Date.now(), uid: p.uid || null };
    saveAll(s);
  }

  // ── Account sync ────────────────────────────────────────────────────────
  const SS = () => window.SonicSandbox;
  async function currentUser() {
    const ss = SS(); if (!ss) return null;
    try { return ss.authReady ? await ss.authReady() : ss.getUser(); } catch (e) { return null; }
  }
  // If the account copy couldn't be read, never write over it from this page
  const syncFailed = {};
  async function pushRemote(gameId, p) {
    const ss = SS(); if (!ss || !ss.saveDynamicProgress || !ss.getUser() || syncFailed[gameId]) return;
    try { await ss.saveDynamicProgress(gameId, { level: p.level, best: p.best, rounds: p.rounds, updated: p.updated }); } catch (e) {}
  }
  // Merge local and account progress; returns the progress to use.
  async function sync(gameId) {
    let local = progress(gameId);
    const user = await currentUser();
    if (!user) return local;                                  // guest: local only
    // Local progress that belongs to a different account is not this player's
    const mine = !local.uid || local.uid === user.id;
    let remote = null;
    try { remote = await SS().getDynamicProgress(gameId); }
    catch (e) {
      // Couldn't read the account copy: play from local (or fresh), don't save to the account
      syncFailed[gameId] = true;
      return mine ? local : { level: 1, best: 1, rounds: 0, history: [], updated: 0, uid: null };
    }
    syncFailed[gameId] = false;
    const rUpdated = remote ? Date.parse(remote.updated_at) || 0 : 0;
    let use;
    if (!mine) {
      use = remote
        ? { level: clampLevel(gameId, remote.level), best: clampLevel(gameId, remote.best), rounds: remote.rounds || 0, history: [], updated: rUpdated }
        : { level: 1, best: 1, rounds: 0, history: [], updated: 0 };
    } else if (remote && rUpdated > local.updated) {
      use = { level: clampLevel(gameId, remote.level), best: Math.max(local.best, clampLevel(gameId, remote.best)),
              rounds: Math.max(local.rounds, remote.rounds || 0), history: local.history, updated: rUpdated };
    } else {
      use = { ...local, best: Math.max(local.best, remote ? clampLevel(gameId, remote.best) : 1) };
      if (local.rounds > 0) await pushRemote(gameId, { ...use, updated: use.updated || Date.now() });
    }
    use.uid = user.id;
    setProgress(gameId, use);
    return progress(gameId);
  }

  const textFor = (t, lv) => (typeof t === 'function' ? t(lv) : t);

  // ── URL helpers ─────────────────────────────────────────────────────────
  function params() { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(); } }
  function isDynamicMode() { return params().get('dynamic') === '1'; }
  // Free-play page: no query string at all (not Daily, Battle, bot, etc.)
  function isPlainPage() { return [...params().keys()].length === 0; }
  function freeUrl() { return location.pathname; }
  function dynamicUrl() { return location.pathname + '?dynamic=1'; }

  // ── Settings rows: keep each label with its control ──────────────────────
  // Settings rows are flat lists (label, control, divider, label, control…), so
  // on narrow screens a label could wrap to the end of one line and its control
  // to the start of the next. Wrap each label + its controls in a .ss-group so
  // they wrap together. Groups are display:contents on wide screens (no change
  // to the desktop layout) and become nowrap flex groups in daw-ui.css on phones.
  const LABEL_SEL = '.label, .settings-label';
  const DIVIDER_RE = /(^|\s)(seg-divider|vdiv|mini-vdiv|settings-divider)(\s|$)/;
  function isBreak(el) {
    if (el.matches(LABEL_SEL)) return true;
    if (DIVIDER_RE.test(el.className || '')) return true;
    if (el.classList.contains('shortcuts-wrap')) return true;
    if (/margin-left:\s*auto/.test(el.getAttribute('style') || '')) return true;
    return false;
  }
  function groupChildren(container) {
    const kids = [...container.children];
    for (let i = 0; i < kids.length; i++) {
      const el = kids[i];
      if (el.classList.contains('ss-group')) continue;
      if (el.classList.contains('dyn-mode')) { groupChildren(el); continue; }
      if (!el.matches(LABEL_SEL)) continue;
      const g = document.createElement('span');
      g.className = 'ss-group';
      container.insertBefore(g, el);
      g.appendChild(el);
      while (i + 1 < kids.length && !isBreak(kids[i + 1]) &&
             !kids[i + 1].classList.contains('ss-group') && !kids[i + 1].classList.contains('dyn-mode')) {
        g.appendChild(kids[++i]);
      }
    }
  }
  function groupSettingsRows() {
    document.querySelectorAll('.settings-bar .settings-row, .settings-card .settings-row')
      .forEach(row => { try { groupChildren(row); } catch (e) {} });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', groupSettingsRows);
  else groupSettingsRows();
  window.addEventListener('load', groupSettingsRows);

  // ── Mode switch (Free play | Dynamic) at the start of the settings bar ──
  function injectModeSwitch(dynamicOn, rowSel, ownRow) {
    const row = document.querySelector(rowSel || '.settings-bar .settings-row, .settings-card .settings-row');
    if (!row || document.querySelector('.dyn-mode')) return;
    const wrap = document.createElement('span');
    wrap.className = 'dyn-mode';
    wrap.style.display = 'contents';
    wrap.innerHTML = `<span class="label">Mode</span>
      <div class="pill${dynamicOn ? '' : ' active'}" data-mode="free" title="Choose your own settings">Free play</div>
      <div class="pill${dynamicOn ? ' active' : ''}" data-mode="dynamic" title="Difficulty adapts as you improve">Dynamic</div>
      ${ownRow ? '' : '<div class="vdiv"></div>'}`;
    wrap.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'); if (!m) return;
      if (m.dataset.mode === 'dynamic' && !dynamicOn) location.href = dynamicUrl();
      if (m.dataset.mode === 'free' && dynamicOn) location.href = freeUrl();
    });
    if (ownRow) {
      // A row of its own above the game's first settings row (+ the game's divider)
      const r = document.createElement('div');
      r.className = 'settings-row dyn-mode-row';
      r.appendChild(wrap);
      row.parentNode.insertBefore(r, row);
      if (ownRow.divider) { const d = document.createElement('div'); d.className = ownRow.divider; row.parentNode.insertBefore(d, row); }
      groupSettingsRows();
      return;
    }
    row.insertBefore(wrap, row.firstChild);
    groupSettingsRows();
  }

  function lockControls(cfg, on) {
    (cfg.lockSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => {
      if (el.closest('.dyn-mode')) return;   // never lock the mode switch itself
      el.classList.toggle('dt-locked', on);
      if (on) { el.setAttribute('aria-disabled', 'true'); el.title = 'Set by your Dynamic level'; }
    }));
  }

  // ── In-game attach ──────────────────────────────────────────────────────
  /**
   * cfg = {
   *   gameId,                    // key in LADDERS
   *   roundFn: 'newRound',       // global function that starts a question
   *   answerFns: ['submitAnswer'],
   *   skipFns:   ['skipRound'],  // count as a miss
   *   getScore(), getStreak(), isAnswered(),
   *   getRaw(),                  // optional: raw 0–100 of the last answer (accuracy games)
   *   apply(params, level),      // set the game to this level's settings
   *   lockSelectors: [...],      // controls the ladder decides
   *   hideSelectors: [...],      // controls to hide (e.g. "New Round", which would skip for free)
   *   modeSwitchRow: 'selector', // optional: where the Free play | Dynamic switch goes
   *   modeSwitchOwnRow: { divider: 'class' }, // optional: give the switch a row of its own
   *   beforeRound(),             // optional, runs before every question
   *   nextButton: 'selector',    // optional: a New Round button shown only after each answer, as "Next"
   * Accuracy games: each answer's raw 0–100 score is read from the ss:round
   * event that SonicSandbox.saveScore() dispatches.
   *   ready(),                   // optional promise awaited before start
   *   start(),                   // begin the first question (called from a click)
   *   stop(),                    // silence the game's audio
   * }
   */
  function attach(cfg) {
    const L = LADDERS[cfg.gameId];
    if (!L) return null;
    const on = isDynamicMode();
    if (on || isPlainPage()) injectModeSwitch(on, cfg.modeSwitchRow, cfg.modeSwitchOwnRow);
    if (!on) return null;

    injectCSS();
    let prog = progress(cfg.gameId);
    let inRound = false;
    let results = [];        // [{ correct, points, raw }]
    let finished = true;     // true until the first round starts
    let levelAtStart = prog.level;

    const lv = () => L.levels[prog.level - 1];
    function applyLevel() {
      try { cfg.apply(lv().params, prog.level); } catch (e) { console.warn('[Dynamic] apply failed', e); }
    }
    applyLevel();
    lockControls(cfg, true);
    (cfg.hideSelectors || []).forEach(sel => document.querySelectorAll(sel).forEach(el => el.classList.add('dt-hidden')));

    // HUD strip under the game bar
    const hud = document.createElement('div');
    hud.className = 'dt-hud'; setAccentVars(hud, L);
    const bar = document.querySelector('.game-bar');
    if (bar && bar.parentNode) bar.parentNode.insertBefore(hud, bar.nextSibling); else document.body.prepend(hud);
    function paintHud() {
      hud.innerHTML = `<span class="dt-hud-tag">Dynamic · Level ${prog.level}</span>
        <span class="dt-hud-game">${lv().chips.map(esc).join(' · ')}</span>
        <span class="dt-hud-dots">${Array.from({ length: L.rounds }, (_, i) => {
          const r = results[i];
          const cls = r ? (r.correct ? ' c' : ' w') : (i === results.length && !finished ? ' cur' : '');
          return `<span class="dt-dot${cls}"></span>`;
        }).join('')}</span>
        <a class="dt-hud-exit" href="${freeUrl()}">Exit</a>`;
    }
    paintHud();

    // Each answer's raw 0–100 score arrives on the ss:round event from saveScore()
    let lastRaw = null;
    document.addEventListener('ss:round', e => {
      const d = e.detail || {};
      if (d.game === cfg.gameId && typeof d.rawScore === 'number') lastRaw = d.rawScore;
    });
    // Games that don't auto-advance: their New Round button becomes "Next",
    // hidden until the current answer is checked
    const nextBtn = cfg.nextButton ? document.querySelector(cfg.nextButton) : null;

    // Wrap answer + skip functions to record each question
    const wrap = (name, isSkip) => {
      const orig = window[name];
      if (typeof orig !== 'function') return;
      window[name] = function () {
        if (finished || results.length >= L.rounds) return;
        // Record only when this call resolves an open question (unanswered → answered)
        const s0 = cfg.getScore(), was = cfg.isAnswered();
        lastRaw = null;
        const ret = orig.apply(this, arguments);
        if (!was && cfg.isAnswered()) {
          const points = Math.max(0, cfg.getScore() - s0);
          const correct = !isSkip && cfg.getStreak() > 0;
          const raw = isSkip ? 0 : (lastRaw != null ? lastRaw : (correct ? 100 : 0));
          results.push({ correct, points, raw });
          questionOpen = false;
          paintHud();
          if (nextBtn) {
            nextBtn.textContent = results.length >= L.rounds ? 'See results →' : 'Next →';
            nextBtn.classList.remove('dt-hidden');
          }
        }
        return ret;
      };
    };
    (cfg.answerFns || ['submitAnswer']).forEach(n => wrap(n, false));
    (cfg.skipFns || []).forEach(n => wrap(n, true));

    // Wrap the question function: after the last question, score the round
    const roundName = cfg.roundFn || 'newRound';
    const origRound = window[roundName];
    let questionOpen = false;
    window[roundName] = function () {
      if (finished) return;
      // Moving on from an unanswered question (New Round, Enter…) counts as a miss
      if (questionOpen && cfg.isAnswered && !cfg.isAnswered()) {
        results.push({ correct: false, points: 0, raw: 0 });
        questionOpen = false;
        paintHud();
      }
      if (results.length >= L.rounds) { finishRound(); return; }
      try { cfg.beforeRound && cfg.beforeRound(); } catch (e) {}
      if (nextBtn) nextBtn.classList.add('dt-hidden');
      questionOpen = true;
      return origRound.apply(this, arguments);
    };

    function startRound() {
      results = []; questionOpen = false;
      levelAtStart = prog.level;
      applyLevel();
      finished = false; inRound = true;
      paintHud();
      try { cfg.start(); } catch (e) { console.error(e); }
    }

    function finishRound() {
      if (finished) return;
      finished = true; inRound = false;
      try { cfg.stop && cfg.stop(); } catch (e) {}
      const total = results.length;
      const correct = results.filter(r => r.correct).length;
      const points = results.reduce((a, r) => a + r.points, 0);
      const avg = total ? Math.round(results.reduce((a, r) => a + r.raw, 0) / total) : 0;
      const r = { correct, total, avg };
      const from = prog.level, max = L.levels.length;
      let outcome = 'stay';
      const fromLv = L.levels[from - 1];
      if (L.up(r, fromLv)) outcome = from < max ? 'up' : 'top';
      else if (L.down(r, fromLv) && from > 1) outcome = 'down';
      const to = outcome === 'up' ? from + 1 : outcome === 'down' ? from - 1 : from;
      const user = SS() && SS().getUser();
      prog = {
        level: to, best: Math.max(prog.best, to), rounds: prog.rounds + 1,
        history: prog.history.concat([{ t: Date.now(), level: from, correct, total, points, avg, outcome }]),
        updated: Date.now(), uid: user ? user.id : prog.uid,
      };
      setProgress(cfg.gameId, prog);
      pushRemote(cfg.gameId, prog);
      try { if (window.umami) umami.track('dynamic-round', { game: cfg.gameId, level: from, correct, total, outcome }); } catch (e) {}
      paintHud();
      showResult({ from, to, outcome, correct, total, points, avg });
    }

    const ready = Promise.resolve(cfg.ready ? cfg.ready() : null).catch(() => {});

    // ── Overlays ── (never show how many levels exist)
    const bestLine = () => prog.best > prog.level ? ` <span class="dyn-best">Best: Level ${prog.best}</span>` : '';

    function showIntro() {
      const ov = document.createElement('div');
      ov.className = 'dt-overlay'; setAccentVars(ov, L);
      const first = prog.rounds === 0;
      ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dynTitle">
        <div class="dt-eyebrow">Dynamic mode</div>
        <h2 class="dt-title" id="dynTitle">${esc(L.name)}<small>Level ${prog.level}${bestLine()}</small></h2>
        <p class="dt-sub">${first
          ? 'The difficulty adapts to you. You start on the easiest settings and they get harder as you improve. Your level is your skill rating for this game.'
          : `Welcome back. You're on Level ${prog.level}.`}</p>
        <div class="dt-chips"><span class="dt-chip">${L.rounds} ${L.metric === 'avg' ? 'targets' : 'questions'} per round</span>${lv().chips.map(c => `<span class="dt-chip">${esc(c)}</span>`).join('')}</div>
        <p class="dt-sub" style="margin-top:12px">${esc(textFor(L.rule, lv()))}</p>
        <div class="dt-actions">
          <button class="dt-btn primary" data-act="start">Start Level ${prog.level} &rarr;</button>
          <a class="dt-link" href="${freeUrl()}">Free play instead</a>
        </div>
        <div class="dt-hint">Each question plays a random loop. Settings are set by your level.</div>
      </div>`;
      document.body.appendChild(ov);
      const btn = ov.querySelector('[data-act="start"]');
      btn.focus();
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Loading…';
        await Promise.race([ready, new Promise(r => setTimeout(r, 4000))]);
        ov.remove(); startRound();
      });
      return ov;
    }

    function showResult(r) {
      const ov = document.createElement('div');
      ov.className = 'dt-overlay'; setAccentVars(ov, L);
      const next = L.levels[r.to - 1];
      const head = {
        up:   `Level up! <span class="dyn-arrow">${r.from} &rarr; ${r.to}</span>`,
        top:  `Top level held`,
        stay: `Level ${r.to}`,
        down: `Back to Level ${r.to}`,
      }[r.outcome];
      const msg = {
        up:   `New at Level ${r.to}: ${esc(next.unlock)}`,
        top:  `This is as hard as it gets. Keep it up.`,
        stay: esc(textFor(L.upHint, L.levels[r.to - 1])),
        down: `Settle in here, then climb back.`,
      }[r.outcome];
      const dots = results.map(x => `<span class="dt-dot ${x.correct ? 'c' : 'w'}"></span>`).join('');
      ov.innerHTML = `<div class="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dynResTitle">
        <div class="dt-eyebrow">Dynamic · ${esc(L.name)}</div>
        <h2 class="dt-title dyn-${r.outcome}" id="dynResTitle">${head}</h2>
        ${L.metric === 'avg'
          ? `<div class="dt-result-score"><span class="dt-big">${r.avg}</span><span class="dt-big-lbl">average accuracy &middot; ${r.points} points</span></div>`
          : `<div class="dt-result-score"><span class="dt-big">${r.correct}/${r.total}</span><span class="dt-big-lbl">correct &middot; ${r.points} points</span></div>`}
        <div class="dt-rounds">${dots}</div>
        <p class="dt-sub">${msg}</p>
        <div class="dt-chips">${next.chips.map(c => `<span class="dt-chip">${esc(c)}</span>`).join('')}</div>
        <div class="dt-actions">
          <button class="dt-btn primary" data-act="next">Play Level ${r.to} &rarr;</button>
          <a class="dt-link" href="${freeUrl()}">Done</a>
        </div>
      </div>`;
      document.body.appendChild(ov);
      const btn = ov.querySelector('[data-act="next"]');
      btn.focus();
      btn.addEventListener('click', () => { ov.remove(); startRound(); });
    }

    // Extra styles (level track + outcome colours)
    if (!document.getElementById('dyn-css')) {
      const st = document.createElement('style'); st.id = 'dyn-css';
      st.textContent = `
        .dyn-best{font-family:'DM Mono',monospace;font-size:.5em;letter-spacing:.08em;color:var(--muted,#8f998b);margin-left:10px}
        .dyn-arrow{font-family:'DM Mono',monospace;font-size:.55em;color:var(--muted,#8f998b);margin-left:8px;vertical-align:middle}
        .dt-title.dyn-up{color:var(--green,#8fbf7f)}
        .dt-title.dyn-down{color:var(--red,#e07b62)}`;
      document.head.appendChild(st);
    }

    let introEl = null;
    const showIntroNow = () => { if (introEl) introEl.remove(); introEl = showIntro(); };
    // Load account progress first (wait up to ~3 s), then show the intro.
    // If it arrives later, adopt it as long as no round has started.
    const synced = sync(cfg.gameId);
    let adopted = false;
    Promise.race([synced, new Promise(r => setTimeout(() => r(null), 3000))]).then(p => {
      if (p) { adopted = true; prog = p; applyLevel(); paintHud(); }
      showIntroNow();
    });
    synced.then(p => {
      if (adopted || !p || inRound || prog.rounds > p.rounds) return;
      adopted = true; prog = p; applyLevel(); paintHud();
      if (introEl && introEl.isConnected) showIntroNow();
    });
    // Signing in while on this page: pick up the account's level between rounds
    document.addEventListener('ss:authchange', async () => {
      const p = await sync(cfg.gameId);
      if (inRound || !p || p.level === prog.level) { if (p) prog.best = Math.max(prog.best, p.best); return; }
      prog = p; applyLevel(); paintHud();
      if (introEl && introEl.isConnected) showIntroNow();
    });
    return { level: () => prog.level };
  }

  // Extra keys for a game's scoring settings while in Dynamic mode, so saved
  // scores can be told apart: { dynamic: <level> }. (Not "mode": some games
  // already use that key for scoring.)
  function tag(gameId) {
    if (!isDynamicMode() || !LADDERS[gameId]) return {};
    return { dynamic: progress(gameId).level };
  }

  window.DynamicTraining = { LADDERS, attach, progress, sync, isDynamicMode, tag };
})();
