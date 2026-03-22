export type MusicStyle =
  | 'house'
  | 'techno'
  | 'trance'
  | 'drum-and-bass'
  | 'hip-hop'
  | 'rnb'
  | 'pop'
  | 'afrobeats'
  | 'latin'
  | 'open-format'
  | 'ambient'
  | 'unknown';

export type CompatibilityStatus = 'green' | 'amber' | 'red';

export interface AdvisorAudioLabel {
  label: string;
  score: number;
}

export interface TrackProfile {
  id: string;
  title: string;
  artist: string;
  bpm: number | null;
  key: string | null;
  duration: number | null;
  audioLabels: AdvisorAudioLabel[];
}

export interface StyleProfile {
  style: MusicStyle;
  label: string;
  confidence: number;
  energy: number;
  transitionLabel: string;
  preferredFx: 'none' | 'filter' | 'echo' | 'reverb' | 'roll';
  transitionLengthBars: number;
  coachingFocus: string;
}

export interface MixRecommendation {
  status: CompatibilityStatus;
  score: number;
  reason: string;
  stylePairing: string;
  genreStrategy: string;
  learnTip: string;
  transitionSummary: string;
  transitionSteps: string[];
  assistNarration: string[];
  preferredFx: StyleProfile['preferredFx'];
  transitionLengthBars: number;
  bpmDelta: number | null;
  keyRelation: 'perfect' | 'compatible' | 'unknown' | 'clash';
}

const STYLE_LABELS: Array<{
  style: MusicStyle;
  label: string;
  matches: RegExp[];
  energy: number;
  transitionLabel: string;
  preferredFx: StyleProfile['preferredFx'];
  transitionLengthBars: number;
  coachingFocus: string;
}> = [
  {
    style: 'house',
    label: 'House',
    matches: [/house/i, /dance music/i, /electronic music/i],
    energy: 70,
    transitionLabel: 'Long EQ blend',
    preferredFx: 'filter',
    transitionLengthBars: 16,
    coachingFocus: 'Blend over phrases, keep the groove stable, and swap the lows with patience.',
  },
  {
    style: 'techno',
    label: 'Techno',
    matches: [/techno/i, /electronic music/i],
    energy: 76,
    transitionLabel: 'Driving layer blend',
    preferredFx: 'filter',
    transitionLengthBars: 16,
    coachingFocus: 'Use longer blends, preserve pressure, and avoid overusing melodic clashes.',
  },
  {
    style: 'trance',
    label: 'Trance',
    matches: [/trance/i, /electronic music/i],
    energy: 74,
    transitionLabel: 'Breakdown lift',
    preferredFx: 'reverb',
    transitionLengthBars: 16,
    coachingFocus: 'Respect the breakdown and let melodic phrasing lead the transition.',
  },
  {
    style: 'drum-and-bass',
    label: 'Drum & Bass',
    matches: [/drum and bass/i, /drum.?n.?bass/i, /jungle/i],
    energy: 84,
    transitionLabel: 'Fast cut with phrase lock',
    preferredFx: 'echo',
    transitionLengthBars: 8,
    coachingFocus: 'Transitions need discipline: phrase-lock first, then move quickly and cleanly.',
  },
  {
    style: 'hip-hop',
    label: 'Hip-Hop',
    matches: [/hip hop/i, /rap/i, /trap music/i],
    energy: 66,
    transitionLabel: 'Quick cut / echo out',
    preferredFx: 'echo',
    transitionLengthBars: 4,
    coachingFocus: 'Use bars and vocal space, not long EDM-style layering.',
  },
  {
    style: 'rnb',
    label: 'R&B',
    matches: [/r&b/i, /rhythm and blues/i, /soul music/i],
    energy: 52,
    transitionLabel: 'Smooth phrase handoff',
    preferredFx: 'reverb',
    transitionLengthBars: 8,
    coachingFocus: 'Prioritize phrasing and tone. Keep the transition warm and understated.',
  },
  {
    style: 'pop',
    label: 'Pop',
    matches: [/pop music/i, /pop/i],
    energy: 60,
    transitionLabel: 'Hook-friendly cut',
    preferredFx: 'echo',
    transitionLengthBars: 4,
    coachingFocus: 'Hook timing matters more than long blends. Keep the crowd anchor obvious.',
  },
  {
    style: 'afrobeats',
    label: 'Afrobeats',
    matches: [/afrobeats/i, /afrobeat/i],
    energy: 64,
    transitionLabel: 'Groove-led blend',
    preferredFx: 'filter',
    transitionLengthBars: 8,
    coachingFocus: 'Protect the groove pocket and let percussion lead the transition.',
  },
  {
    style: 'latin',
    label: 'Latin',
    matches: [/latin/i, /reggaeton/i, /salsa/i, /bachata/i, /dembow/i],
    energy: 68,
    transitionLabel: 'Rhythm-led cut',
    preferredFx: 'echo',
    transitionLengthBars: 4,
    coachingFocus: 'Use the rhythm accent to move. Long harmonic blends are usually less important.',
  },
  {
    style: 'ambient',
    label: 'Ambient',
    matches: [/ambient/i, /chill/i, /downtempo/i],
    energy: 34,
    transitionLabel: 'Texture fade',
    preferredFx: 'reverb',
    transitionLengthBars: 16,
    coachingFocus: 'Use texture, space, and gradual tone changes instead of aggressive cuts.',
  },
  {
    style: 'open-format',
    label: 'Open Format',
    matches: [/music/i],
    energy: 58,
    transitionLabel: 'Contextual handoff',
    preferredFx: 'echo',
    transitionLengthBars: 8,
    coachingFocus: 'Read the crowd and choose the cleanest route: cut, blend, or reset at a breakdown.',
  },
];

const STYLE_COMPATIBILITY: Record<MusicStyle, Partial<Record<MusicStyle, number>>> = {
  house: { house: 22, techno: 18, trance: 14, 'open-format': 10, afrobeats: 2, pop: 6, 'hip-hop': -10, 'drum-and-bass': -12, latin: -4, ambient: 8, rnb: -2, unknown: 0 },
  techno: { house: 18, techno: 22, trance: 12, 'open-format': 6, pop: -2, 'hip-hop': -12, 'drum-and-bass': -4, ambient: 8, rnb: -8, afrobeats: -4, latin: -6, unknown: 0 },
  trance: { house: 14, techno: 12, trance: 22, pop: 4, ambient: 10, 'open-format': 8, 'hip-hop': -14, 'drum-and-bass': -10, afrobeats: -6, latin: -6, rnb: -4, unknown: 0 },
  'drum-and-bass': { 'drum-and-bass': 22, techno: -4, house: -12, 'hip-hop': 4, 'open-format': 4, pop: -6, ambient: -10, afrobeats: -10, latin: -10, rnb: -12, trance: -10, unknown: 0 },
  'hip-hop': { 'hip-hop': 22, rnb: 16, pop: 10, latin: 8, afrobeats: 8, 'open-format': 12, house: -10, techno: -12, trance: -14, ambient: -4, 'drum-and-bass': 4, unknown: 0 },
  rnb: { rnb: 22, 'hip-hop': 16, pop: 10, afrobeats: 8, 'open-format': 10, ambient: 6, house: -2, techno: -8, trance: -4, latin: 4, 'drum-and-bass': -12, unknown: 0 },
  pop: { pop: 20, 'hip-hop': 10, rnb: 10, 'open-format': 14, latin: 10, afrobeats: 8, house: 6, trance: 4, techno: -2, ambient: 0, 'drum-and-bass': -6, unknown: 0 },
  afrobeats: { afrobeats: 22, latin: 12, pop: 8, rnb: 8, 'hip-hop': 8, 'open-format': 12, house: 2, techno: -4, trance: -6, ambient: -4, 'drum-and-bass': -10, unknown: 0 },
  latin: { latin: 22, afrobeats: 12, pop: 10, 'hip-hop': 8, 'open-format': 12, rnb: 4, house: -4, techno: -6, trance: -6, ambient: -4, 'drum-and-bass': -10, unknown: 0 },
  'open-format': { 'open-format': 18, pop: 14, 'hip-hop': 12, rnb: 10, afrobeats: 12, latin: 12, house: 10, techno: 6, trance: 8, ambient: 0, 'drum-and-bass': 4, unknown: 0 },
  ambient: { ambient: 20, house: 8, techno: 8, trance: 10, 'open-format': 0, pop: 0, rnb: 6, 'hip-hop': -4, afrobeats: -4, latin: -4, 'drum-and-bass': -10, unknown: 0 },
  unknown: {},
};

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function normalizeKey(key: string | null) {
  if (!key) {
    return null;
  }

  const match = key.trim().match(/^([A-G](?:#|b)?)(m)?$/i);
  if (!match) {
    return null;
  }

  const note = match[1][0].toUpperCase() + (match[1].slice(1) || '');
  const semitone = NOTE_TO_SEMITONE[note];
  if (typeof semitone !== 'number') {
    return null;
  }

  return {
    semitone,
    minor: Boolean(match[2]),
  };
}

function getKeyRelation(referenceKey: string | null, candidateKey: string | null): MixRecommendation['keyRelation'] {
  const left = normalizeKey(referenceKey);
  const right = normalizeKey(candidateKey);
  if (!left || !right) {
    return 'unknown';
  }

  const delta = Math.abs(left.semitone - right.semitone);
  const wrappedDelta = Math.min(delta, 12 - delta);
  if (wrappedDelta === 0 && left.minor === right.minor) {
    return 'perfect';
  }
  if ((wrappedDelta === 0 && left.minor !== right.minor) || wrappedDelta === 1 || wrappedDelta === 2) {
    return 'compatible';
  }
  return 'clash';
}

function estimateStyleFromBpm(bpm: number | null): MusicStyle {
  if (!bpm) {
    return 'unknown';
  }
  if (bpm >= 168) return 'drum-and-bass';
  if (bpm >= 132) return 'techno';
  if (bpm >= 124) return 'house';
  if (bpm >= 116) return 'afrobeats';
  if (bpm >= 96) return 'hip-hop';
  if (bpm >= 82) return 'rnb';
  if (bpm >= 70) return 'pop';
  return 'ambient';
}

function describeStatus(score: number): CompatibilityStatus {
  if (score >= 72) return 'green';
  if (score >= 46) return 'amber';
  return 'red';
}

function getStyleMetadata(style: MusicStyle): StyleProfile {
  const fallback = STYLE_LABELS.find((entry) => entry.style === style) ?? STYLE_LABELS.find((entry) => entry.style === 'open-format')!;
  return {
    style: fallback.style,
    label: fallback.label,
    confidence: 0.4,
    energy: fallback.energy,
    transitionLabel: fallback.transitionLabel,
    preferredFx: fallback.preferredFx,
    transitionLengthBars: fallback.transitionLengthBars,
    coachingFocus: fallback.coachingFocus,
  };
}

function styleCompatibility(left: MusicStyle, right: MusicStyle) {
  return STYLE_COMPATIBILITY[left]?.[right] ?? STYLE_COMPATIBILITY[right]?.[left] ?? 0;
}

function explainKeyRelation(relation: MixRecommendation['keyRelation']) {
  if (relation === 'perfect') return 'keys are aligned cleanly';
  if (relation === 'compatible') return 'harmonic movement is workable';
  if (relation === 'clash') return 'key movement may sound tense';
  return 'harmonic data is limited';
}

function explainBpmDelta(delta: number | null) {
  if (delta === null) return 'BPM data is incomplete';
  if (delta <= 1) return 'tempo match is tight';
  if (delta <= 3) return 'tempo gap is easy to correct';
  if (delta <= 6) return 'tempo gap is workable with preparation';
  return 'tempo gap is large enough to feel obvious';
}

function buildGenreStrategy(referenceStyle: StyleProfile, candidateStyle: StyleProfile, status: CompatibilityStatus) {
  if (referenceStyle.style === candidateStyle.style) {
    return `${referenceStyle.label} to ${candidateStyle.label} works best as a ${candidateStyle.transitionLabel.toLowerCase()}.`;
  }

  if (status === 'green' || status === 'amber') {
    return `Cross-genre move from ${referenceStyle.label} to ${candidateStyle.label}: reset at a phrase marker, then let the incoming groove establish itself before the full handoff.`;
  }

  return `${referenceStyle.label} into ${candidateStyle.label} is a high-risk shift. Treat it as a reset transition, not a long blend.`;
}

function buildTransitionSteps(reference: TrackProfile, candidate: TrackProfile, referenceStyle: StyleProfile, candidateStyle: StyleProfile, status: CompatibilityStatus, bpmDelta: number | null) {
  const bars = Math.max(referenceStyle.transitionLengthBars, candidateStyle.transitionLengthBars);
  const steps = [
    `Start the change on a phrase boundary and count ${bars} bars before the full handoff.`,
    bpmDelta !== null && bpmDelta > 1
      ? `Trim the incoming deck by about ${bpmDelta.toFixed(1)} BPM or use sync before you open the blend.`
      : 'Keep the tempos locked before you move the crossfader past center.',
    `Use ${candidateStyle.preferredFx === 'none' ? 'clean EQ control' : candidateStyle.preferredFx} on the incoming deck, then swap the low EQ deliberately.`,
  ];

  if (status === 'red') {
    steps.push('Avoid a long overlap. Cut on a breakdown, echo out, or use a hard reset between sections.');
  } else if (referenceStyle.style !== candidateStyle.style) {
    steps.push('Because this is a cross-genre blend, let the outgoing deck clear space before the new rhythm takes over.');
  } else {
    steps.push('Hold the blend long enough to confirm phrase lock, then finish the crossfader in one controlled move.');
  }

  return steps;
}

export function inferStyleProfile(track: TrackProfile): StyleProfile {
  const labelMatches = STYLE_LABELS.flatMap((entry) =>
    entry.matches
      .filter((matcher) => track.audioLabels.some((label) => matcher.test(label.label)))
      .map(() => entry),
  );

  const byLabel = labelMatches[0];
  const fallbackStyle = estimateStyleFromBpm(track.bpm);
  const chosen = byLabel ?? STYLE_LABELS.find((entry) => entry.style === fallbackStyle) ?? STYLE_LABELS.find((entry) => entry.style === 'open-format')!;
  const strongestLabelScore =
    track.audioLabels.find((label) => chosen.matches.some((matcher) => matcher.test(label.label)))?.score ?? 0;

  return {
    style: chosen.style,
    label: chosen.label,
    confidence: clamp(byLabel ? 0.45 + strongestLabelScore * 0.5 : track.bpm ? 0.4 : 0.2, 0.2, 0.98),
    energy: chosen.energy,
    transitionLabel: chosen.transitionLabel,
    preferredFx: chosen.preferredFx,
    transitionLengthBars: chosen.transitionLengthBars,
    coachingFocus: chosen.coachingFocus,
  };
}

export function evaluateMixCompatibility(reference: TrackProfile, candidate: TrackProfile): MixRecommendation {
  const referenceStyle = inferStyleProfile(reference);
  const candidateStyle = inferStyleProfile(candidate);
  const delta = reference.bpm !== null && candidate.bpm !== null ? Math.abs(reference.bpm - candidate.bpm) : null;
  const bpmScore =
    delta === null
      ? 0
      : delta <= 1
        ? 24
        : delta <= 3
          ? 14
          : delta <= 6
            ? 2
            : delta <= 10
              ? -14
              : -28;
  const relation = getKeyRelation(reference.key, candidate.key);
  const keyScore = relation === 'perfect' ? 16 : relation === 'compatible' ? 9 : relation === 'clash' ? -14 : 0;
  const styleScore = styleCompatibility(referenceStyle.style, candidateStyle.style);
  const energyDelta = Math.abs(candidateStyle.energy - referenceStyle.energy);
  const energyScore = energyDelta <= 8 ? 10 : energyDelta <= 16 ? 4 : energyDelta <= 26 ? -3 : -12;

  const rawScore = 50 + bpmScore + keyScore + styleScore + energyScore;
  const score = clamp(Math.round(rawScore), 0, 100);
  const status = describeStatus(score);
  const reason = `${candidate.title} is ${status === 'green' ? 'a strong fit' : status === 'amber' ? 'workable with setup' : 'likely to fight the current mix'} because ${explainBpmDelta(delta)} and ${explainKeyRelation(relation)}.`;
  const stylePairing = `${referenceStyle.label} -> ${candidateStyle.label}`;
  const genreStrategy = buildGenreStrategy(referenceStyle, candidateStyle, status);
  const transitionSteps = buildTransitionSteps(reference, candidate, referenceStyle, candidateStyle, status, delta);
  const learnTip =
    referenceStyle.style === candidateStyle.style
      ? `${stylePairing} rewards patience. ${candidateStyle.coachingFocus}`
      : `This is a cross-genre lesson. ${genreStrategy}`;
  const transitionSummary =
    status === 'green'
      ? `${stylePairing}: use a ${candidateStyle.transitionLabel.toLowerCase()} and finish the handoff after the low swap.`
      : status === 'amber'
        ? `${stylePairing}: prepare the tempo first, then use a shorter, more intentional handoff.`
        : `${stylePairing}: avoid a long overlap and treat this as a reset-style transition.`;
  const assistNarration = [
    `Reading ${candidate.title} as ${candidateStyle.label} with ${score}% compatibility against ${reference.title}.`,
    delta !== null && delta > 1
      ? `I am correcting about ${delta.toFixed(1)} BPM before the blend so the transition feels intentional.`
      : 'Tempo match is already close enough to focus on phrasing and EQ.',
    status === 'red'
      ? 'I will avoid a long blend and use a quick reset-style handoff so the clash stays under control.'
      : `I will lean on ${candidateStyle.preferredFx === 'none' ? 'EQ only' : candidateStyle.preferredFx} and a ${candidateStyle.transitionLengthBars}-bar structure for the handoff.`,
  ];

  return {
    status,
    score,
    reason,
    stylePairing,
    genreStrategy,
    learnTip,
    transitionSummary,
    transitionSteps,
    assistNarration,
    preferredFx: candidateStyle.preferredFx,
    transitionLengthBars: candidateStyle.transitionLengthBars,
    bpmDelta: delta,
    keyRelation: relation,
  };
}
