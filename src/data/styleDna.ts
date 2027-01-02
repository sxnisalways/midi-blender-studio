export type TimeSignature = '6/8' | '4/4';

export type DrumLane = 'kick' | 'snare' | 'hihatClosed' | 'hihatOpen' | 'perc';

export type DrumPattern = Record<DrumLane, number[]>;

export type MusicalKey =
  | 'C'
  | 'Db'
  | 'D'
  | 'Eb'
  | 'E'
  | 'F'
  | 'Gb'
  | 'G'
  | 'Ab'
  | 'A'
  | 'Bb'
  | 'B';

export type BassPatchId =
  | 'finger-bass'
  | 'indie-pick'
  | 'upright-bass'
  | 'analog-sub';

export type KeysPatchId =
  | 'dream-pad'
  | 'rhodes-ep'
  | 'grand-piano'
  | 'clean-guitar'
  | 'jazz-guitar'
  | 'tape-organ';

export interface BassStep {
  degree: number | null;
  octaveOffset?: number;
  velocity: number;
  gateSteps?: number;
}

export interface SynthStep {
  trigger: boolean;
  velocity: number;
  gateSteps?: number;
  voiceMode?: 'chord' | 'arp';
  hand?: 'left' | 'right' | 'both' | 'open';
}

export interface MicroTimingProfile {
  kick?: number;
  snare?: number;
  hihatClosed?: number;
  hihatOpen?: number;
  perc?: number;
  bass?: number;
  keys?: number;
}

export interface VelocityProfile {
  accentBoost?: number;
  ghostScale?: number;
  bassVariation?: number;
}

export interface StyleDnaPack {
  schemaVersion?: 1;
  id: string;
  name: string;
  tag: string;
  defaultSig: TimeSignature;
  bpm: number;
  key: MusicalKey;
  swing: number;
  density: number;
  chords: string[];
  drums68: DrumPattern;
  drums44: DrumPattern;
  bass68: BassStep[];
  bass44: BassStep[];
  synth68: SynthStep[];
  synth44: SynthStep[];
  defaultPatches?: {
    bass: BassPatchId;
    keys: KeysPatchId;
  };
  microTimingMs?: MicroTimingProfile;
  velocityProfile?: VelocityProfile;
}

export interface PatchMeta<T extends string> {
  id: T;
  label: string;
  gmProgram: number;
  supportsStrum?: boolean;
}

export const MUSICAL_KEYS: MusicalKey[] = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

export const KEY_TO_SEMITONE: Record<MusicalKey, number> = {
  C: 0,
  Db: 1,
  D: 2,
  Eb: 3,
  E: 4,
  F: 5,
  Gb: 6,
  G: 7,
  Ab: 8,
  A: 9,
  Bb: 10,
  B: 11,
};

export const DRUM_LANES: { id: DrumLane; label: string; midiNote: number }[] = [
  { id: 'kick', label: 'KICK', midiNote: 36 },
  { id: 'snare', label: 'SNARE', midiNote: 38 },
  { id: 'hihatClosed', label: 'CHH', midiNote: 42 },
  { id: 'hihatOpen', label: 'OHH', midiNote: 46 },
  { id: 'perc', label: 'RIM', midiNote: 37 },
];

export const DRUM_NOTE_MAP: Record<DrumLane, number> = {
  kick: 36,
  snare: 38,
  hihatClosed: 42,
  hihatOpen: 46,
  perc: 37,
};

export const BASS_PATCHES: PatchMeta<BassPatchId>[] = [
  { id: 'finger-bass', label: 'Finger Bass', gmProgram: 33 },
  { id: 'indie-pick', label: 'Indie Pick', gmProgram: 34 },
  { id: 'upright-bass', label: 'Upright Bass', gmProgram: 32 },
  { id: 'analog-sub', label: 'Analog Sub', gmProgram: 38 },
];

export const KEYS_PATCHES: PatchMeta<KeysPatchId>[] = [
  { id: 'dream-pad', label: 'Dream Pad', gmProgram: 89, supportsStrum: false },
  { id: 'rhodes-ep', label: 'Rhodes EP', gmProgram: 4, supportsStrum: true },
  { id: 'grand-piano', label: 'Grand Piano', gmProgram: 0, supportsStrum: false },
  { id: 'clean-guitar', label: 'Clean Guitar', gmProgram: 27, supportsStrum: true },
  { id: 'jazz-guitar', label: 'Jazz Guitar', gmProgram: 26, supportsStrum: true },
  { id: 'tape-organ', label: 'Tape Organ', gmProgram: 16, supportsStrum: false },
];

export const PPQN = 480;
export const TICKS_PER_STEP = 120;

export const TIME_SIGNATURE_META_BYTES: Record<TimeSignature, readonly number[]> = {
  '6/8': [0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08],
  '4/4': [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08],
};

export function getStepsPerBar(sig: TimeSignature): 12 | 16 {
  return sig === '6/8' ? 12 : 16;
}

export function getTicksPerBar(sig: TimeSignature, ppqn = PPQN): number {
  const scale = ppqn / 480;
  return Math.round((sig === '6/8' ? 1440 : 1920) * scale);
}

export function getBassPatchMeta(id: BassPatchId): PatchMeta<BassPatchId> {
  return BASS_PATCHES.find((p) => p.id === id) ?? BASS_PATCHES[0];
}

export function getKeysPatchMeta(id: KeysPatchId): PatchMeta<KeysPatchId> {
  return KEYS_PATCHES.find((p) => p.id === id) ?? KEYS_PATCHES[0];
}

const MAJOR_SCALE_INTERVALS = [0, 2, 4, 5, 7, 9, 11];

const ROMAN_TO_DEGREE: Record<string, { index: number; isMinorDefault: boolean }> = {
  I: { index: 0, isMinorDefault: false },
  i: { index: 0, isMinorDefault: true },
  II: { index: 1, isMinorDefault: false },
  ii: { index: 1, isMinorDefault: true },
  III: { index: 2, isMinorDefault: false },
  iii: { index: 2, isMinorDefault: true },
  IV: { index: 3, isMinorDefault: false },
  iv: { index: 3, isMinorDefault: true },
  V: { index: 4, isMinorDefault: false },
  v: { index: 4, isMinorDefault: true },
  VI: { index: 5, isMinorDefault: false },
  vi: { index: 5, isMinorDefault: true },
  VII: { index: 6, isMinorDefault: false },
  vii: { index: 6, isMinorDefault: true },
};

export interface ParsedChord {
  symbol: string;
  bassMidi: number;
  voicingMidi: number[];
  scaleIntervals: number[];
  rootSemitone?: number;
  bassSemitone?: number;
  bassNoteName?: string;
}

export const SLASH_BASS_OPTIONS = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export function splitBarChords(barEntry: string): string[] {
  const parts = barEntry
    .trim()
    .split(/\s*\|\s*|\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.slice(0, 2);
}

export function formatBarChords(chordsInBar: string[]): string {
  return chordsInBar
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(' ');
}

export const CHORD_ROOTS: MusicalKey[] = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

export const CHORD_QUALITIES = [
  'maj',
  'm',
  'maj7',
  'm7',
  '7',
  '6',
  'add9',
  'm9',
  'm6',
  'sus4',
  'sus2',
  'maj9',
  '9',
  '7sus4',
  'm11',
  '11',
  'dim7',
] as const;

export type ChordQuality = (typeof CHORD_QUALITIES)[number];

const NOTE_LETTER_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const SEMITONE_TO_FLAT_ROOT: MusicalKey[] = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

function parseNoteNameToPitchClass(
  noteRaw: string
): { semitone: number; noteName: string } | null {
  const m = /^([A-G])([b#]?)$/.exec(noteRaw.trim());
  if (!m) return null;
  const [, letter, acc] = m;
  const base = NOTE_LETTER_TO_SEMITONE[letter];
  if (base === undefined) return null;
  const offset = acc === 'b' ? -1 : acc === '#' ? 1 : 0;
  return {
    semitone: ((base + offset) % 12 + 12) % 12,
    noteName: `${letter}${acc}`,
  };
}

function toBassRegisterMidi(semitone: number): number {
  const pc = ((semitone % 12) + 12) % 12;
  let midi = 36 + pc;
  if (midi > 47) midi -= 12;
  if (midi < 36) midi += 12;
  return midi;
}

function computeChordIntervals(suffixRaw: string, isMinorDefault: boolean): number[] {
  const suffix = suffixRaw.toLowerCase().trim();
  const isMinor =
    (isMinorDefault && !suffix.startsWith('maj') && !suffix.startsWith('dom')) ||
    (suffix.startsWith('m') && !suffix.startsWith('maj'));

  if (suffix.includes('dim7')) return [0, 3, 6, 9];
  if (suffix.includes('dim')) return [0, 3, 6];
  if (suffix.includes('7sus4')) return [0, 5, 7, 10];
  if (suffix.includes('m11')) return [0, 3, 7, 10, 14, 17];
  if (suffix.includes('maj9')) return [0, 4, 7, 11, 14];
  if (suffix.includes('maj7')) return [0, 4, 7, 11];
  if (suffix.includes('m9')) return [0, 3, 7, 10, 14];
  if (suffix.includes('m7')) return [0, 3, 7, 10];
  if (suffix.includes('add9')) return isMinor ? [0, 3, 7, 14] : [0, 4, 7, 14];
  if (suffix.includes('sus4')) return [0, 5, 7];
  if (suffix.includes('sus2')) return [0, 2, 7];
  if (suffix.includes('11')) return [0, 5, 7, 10, 14];
  if (suffix.includes('9')) return [0, 4, 7, 10, 14];
  if (suffix.includes('6')) return isMinor ? [0, 3, 7, 9] : [0, 4, 7, 9];
  if (suffix.includes('7')) return isMinor ? [0, 3, 7, 10] : [0, 4, 7, 10];
  return isMinor ? [0, 3, 7] : [0, 4, 7];
}

function buildParsedChordFromPitch(
  symbol: string,
  absSemitone: number,
  intervals: number[],
  slashBass?: { semitone: number; noteName: string }
): ParsedChord {
  const rootPc = ((absSemitone % 12) + 12) % 12;
  const bassPc = slashBass ? ((slashBass.semitone % 12) + 12) % 12 : rootPc;

  // Keep bass comfortably in C2–B2 range (MIDI 36–47)
  const bassMidi = toBassRegisterMidi(bassPc);

  // Keep chord root near middle C (MIDI 57–68) with warm open voicing
  const chordRoot = 60 + rootPc;
  const voicingMidi = intervals.map((iv, idx) => {
    let n = chordRoot + iv;
    if (idx === 0 && n > 66) n -= 12;
    if (n > 81) n -= 12;
    return n;
  });
  voicingMidi.sort((a, b) => a - b);

  return {
    symbol,
    bassMidi,
    voicingMidi,
    scaleIntervals: intervals,
    rootSemitone: rootPc,
    ...(slashBass
      ? { bassSemitone: bassPc, bassNoteName: slashBass.noteName }
      : {}),
  };
}

export function isAbsoluteChordSymbol(input: string): boolean {
  const trimmed = input.trim();
  return (
    /^[A-G]([b#]?)(maj9|maj7|maj|m11|m9|m7|m6|m|add9|dim7|dim|7sus4|sus4|sus2|11|9|7|6)?(\/[A-G][b#]?)?$/i.test(
      trimmed
    ) && /^[A-G]/.test(trimmed)
  );
}

function isValidChordToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return false;
  const slashMatch = /^(.+?)\/([A-G][b#]?)$/.exec(trimmed);
  const main = slashMatch ? slashMatch[1] : trimmed;
  const isRoman = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)([a-zA-Z0-9]*)$/.test(
    main
  );
  const isAbs = isAbsoluteChordSymbol(trimmed);
  return isRoman || isAbs;
}

export function parseRomanChord(roman: string, key: MusicalKey): ParsedChord {
  const trimmed = roman.trim();
  const keySemitone = KEY_TO_SEMITONE[key] ?? 0;

  const slashMatch = /^(.+?)\/([A-G][b#]?)$/.exec(trimmed);
  const mainPart = slashMatch ? slashMatch[1].trim() : trimmed;
  const slashBass = slashMatch
    ? parseNoteNameToPitchClass(slashMatch[2]) ?? undefined
    : undefined;

  // 1. Check Roman numeral first (no overlap with A-G except I/V which are Roman numerals)
  const romanMatch = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(mainPart);
  if (romanMatch) {
    const [, accidental, numeral, suffixRaw] = romanMatch;
    const info = ROMAN_TO_DEGREE[numeral];
    const accOffset = accidental === 'b' ? -1 : accidental === '#' ? 1 : 0;
    const semitone = MAJOR_SCALE_INTERVALS[info.index] + accOffset;
    const intervals = computeChordIntervals(suffixRaw, info.isMinorDefault);
    return buildParsedChordFromPitch(trimmed, keySemitone + semitone, intervals, slashBass);
  }

  // 2. Check Absolute chord symbol (e.g. Cmaj7, Am7, D/F#, G/B, Fmaj7, G6, Dm9, Fm6, E7, Bbadd9)
  const absMatch = /^([A-G])([b#]?)(.*)$/.exec(mainPart);
  if (absMatch) {
    const [, letter, accidental, suffixRaw] = absMatch;
    const baseSemitone = NOTE_LETTER_TO_SEMITONE[letter];
    if (baseSemitone !== undefined) {
      const accOffset = accidental === 'b' ? -1 : accidental === '#' ? 1 : 0;
      const intervals = computeChordIntervals(suffixRaw, false);
      return buildParsedChordFromPitch(trimmed, baseSemitone + accOffset, intervals, slashBass);
    }
  }

  // 3. Safe fallback to I in the active key
  const root = 48 + keySemitone;
  return {
    symbol: trimmed || 'I',
    bassMidi: root - 12,
    voicingMidi: [root + 12, root + 16, root + 19, root + 23],
    scaleIntervals: [0, 4, 7, 11],
    rootSemitone: ((keySemitone % 12) + 12) % 12,
  };
}

export function formatChordFromParts(root: string, quality: string, bass?: string): string {
  const q = quality === 'maj' ? '' : quality;
  const main = `${root}${q}`;
  const cleanBass = (bass ?? '').trim();
  if (cleanBass) {
    const rootInfo = parseNoteNameToPitchClass(root);
    const bassInfo = parseNoteNameToPitchClass(cleanBass);
    if (!rootInfo || !bassInfo || rootInfo.semitone !== bassInfo.semitone) {
      return `${main}/${cleanBass}`;
    }
  }
  return main;
}

export function splitChordParts(symbol: string): {
  root: MusicalKey;
  quality: ChordQuality;
  bass: string;
} {
  const trimmed = symbol.trim();
  const slashMatch = /^(.+?)\/([A-G][b#]?)$/.exec(trimmed);
  const mainPart = slashMatch ? slashMatch[1].trim() : trimmed;
  const bass = slashMatch ? slashMatch[2].trim() : '';

  const absMatch = /^([A-G])([b#]?)(.*)$/.exec(mainPart);
  if (absMatch) {
    const [, letter, acc, suffix] = absMatch;
    const base = NOTE_LETTER_TO_SEMITONE[letter] ?? 0;
    const offset = acc === 'b' ? -1 : acc === '#' ? 1 : 0;
    const root = SEMITONE_TO_FLAT_ROOT[((base + offset) % 12 + 12) % 12];
    const qRaw = suffix.trim() || 'maj';
    const qLower = qRaw.toLowerCase();
    const quality = (CHORD_QUALITIES as readonly string[]).includes(qRaw)
      ? (qRaw as ChordQuality)
      : qLower.startsWith('7sus4')
      ? '7sus4'
      : qLower.startsWith('m11')
      ? 'm11'
      : qLower.startsWith('maj9')
      ? 'maj9'
      : qLower.startsWith('maj7')
      ? 'maj7'
      : qLower.startsWith('dim7')
      ? 'dim7'
      : qLower.startsWith('add9')
      ? 'add9'
      : qLower.startsWith('sus4')
      ? 'sus4'
      : qLower.startsWith('sus2')
      ? 'sus2'
      : qLower.startsWith('m9')
      ? 'm9'
      : qLower.startsWith('m7')
      ? 'm7'
      : qLower.startsWith('m6')
      ? 'm6'
      : qLower.startsWith('11')
      ? '11'
      : qLower.startsWith('9')
      ? '9'
      : qLower.startsWith('m') && !qLower.startsWith('maj')
      ? 'm'
      : qLower.includes('7')
      ? '7'
      : qLower.includes('6')
      ? '6'
      : 'maj';
    return { root, quality, bass };
  }
  return { root: 'C', quality: 'maj7', bass };
}

export function parseChordProgressionText(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Bar-line mode: each segment between `|` represents one bar (1 or 2 chords).
  if (trimmed.includes('|')) {
    const bars: string[] = [];
    for (const seg of trimmed.split('|')) {
      const tokens = seg
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .filter(isValidChordToken)
        .slice(0, 2);
      if (tokens.length > 0) {
        bars.push(tokens.join(' '));
      }
    }
    return bars;
  }

  // Slash-safe legacy mode: preserve `D/F#` (no spaces around `/`) as a single bar token.
  const tokens = trimmed
    .split(/\s+\/\s+|[,;\s]+/)
    .map((t) => t.trim())
    .filter((t) => Boolean(t) && !/^-+$/.test(t));

  return tokens.filter(isValidChordToken);
}

export function resolveBassMidi(
  step: BassStep,
  chord: ParsedChord
): number | null {
  if (step.degree === null || step.degree === undefined) return null;
  const degree = step.degree;
  const octaveOffset = step.octaveOffset ?? 0;

  let interval = 0;
  if (degree === 1) interval = 0;
  else if (degree === 2) interval = 2;
  else if (degree === 3) interval = chord.scaleIntervals[1] ?? 4;
  else if (degree === 4) interval = 5;
  else if (degree === 5) interval = chord.scaleIntervals[2] ?? 7;
  else if (degree === 6) interval = 9;
  else if (degree === 7) interval = chord.scaleIntervals[3] ?? 11;
  else if (degree === 8) interval = 12;
  else interval = 0;

  // Root & octave target the slash bass note when present; other degrees stay relative to chord root.
  const baseMidi =
    degree === 1 || degree === 8 || chord.bassSemitone === undefined || chord.rootSemitone === undefined
      ? chord.bassMidi
      : toBassRegisterMidi(chord.rootSemitone);

  return Math.max(24, Math.min(67, baseMidi + interval + octaveOffset * 12));
}

function makeBass(
  steps: (number | null)[],
  vels: number[],
  gate = 2,
  octaves?: number[]
): BassStep[] {
  return steps.map((degree, i) => ({
    degree,
    velocity: vels[i] ?? (degree === null ? 0 : 92),
    octaveOffset: octaves?.[i] ?? 0,
    gateSteps: degree === null ? 0 : gate,
  }));
}

function makeSynth(
  triggers: number[],
  gate = 3,
  voiceMode: 'chord' | 'arp' = 'chord',
  hands?: ('left' | 'right' | 'both' | 'open' | undefined)[]
): SynthStep[] {
  return triggers.map((velocity, i) => ({
    trigger: velocity > 0,
    velocity,
    gateSteps: velocity > 0 ? gate : 0,
    voiceMode,
    ...(hands?.[i] ? { hand: hands[i] } : {}),
  }));
}

export const BUILT_IN_PRESETS: StyleDnaPack[] = [
  {
    schemaVersion: 1,
    id: 'mars-loner',
    name: 'Mars Loner',
    tag: 'Dream-Pop',
    defaultSig: '6/8',
    bpm: 120,
    key: 'C',
    swing: 12,
    density: 68,
    chords: ['Imaj7', 'vim7', 'IVmaj7', 'V6'],
    defaultPatches: {
      bass: 'finger-bass',
      keys: 'clean-guitar',
    },
    drums68: {
      kick: [108, 0, 0, 0, 0, 62, 0, 0, 86, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 102, 0, 0, 0, 44, 0],
      hihatClosed: [86, 0, 64, 0, 74, 0, 84, 0, 62, 0, 68, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 78],
      perc: [0, 0, 0, 56, 0, 0, 0, 0, 0, 52, 0, 0],
    },
    drums44: {
      kick: [108, 0, 0, 0, 0, 0, 72, 0, 96, 0, 0, 0, 0, 0, 58, 0],
      snare: [0, 0, 0, 0, 102, 0, 0, 42, 0, 0, 0, 0, 104, 0, 0, 0],
      hihatClosed: [86, 0, 62, 0, 80, 0, 64, 0, 86, 0, 62, 0, 78, 0, 60, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 82, 0],
      perc: [0, 0, 0, 0, 0, 0, 56, 0, 0, 0, 0, 0, 0, 0, 52, 0],
    },
    bass68: makeBass(
      [1, null, null, 5, null, 3, 1, null, 5, null, 7, null],
      [104, 0, 0, 78, 0, 72, 96, 0, 82, 0, 74, 0],
      2
    ),
    bass44: makeBass(
      [1, null, null, 5, null, null, 3, null, 1, null, 5, null, null, 7, 5, null],
      [104, 0, 0, 80, 0, 0, 76, 0, 96, 0, 84, 0, 0, 74, 72, 0],
      2
    ),
    synth68: makeSynth([92, 0, 0, 0, 64, 0, 86, 0, 0, 0, 68, 0], 4, 'chord'),
    synth44: makeSynth([90, 0, 0, 0, 0, 0, 68, 0, 84, 0, 0, 0, 0, 0, 66, 0], 4, 'chord'),
    microTimingMs: { snare: 4.5, hihatClosed: -1.5, bass: 1.5, keys: 2 },
    velocityProfile: { accentBoost: 10, ghostScale: 0.88, bassVariation: 8 },
  },
  {
    schemaVersion: 1,
    id: 'bedroom-lofi',
    name: 'Bedroom Lo-Fi',
    tag: 'Dusty Chill',
    defaultSig: '4/4',
    bpm: 88,
    key: 'F',
    swing: 54,
    density: 58,
    chords: ['Imaj7', 'vim7', 'iim7', 'V9'],
    defaultPatches: {
      bass: 'upright-bass',
      keys: 'rhodes-ep',
    },
    drums68: {
      kick: [104, 0, 0, 0, 74, 0, 0, 0, 0, 66, 0, 0],
      snare: [0, 0, 0, 0, 0, 40, 96, 0, 0, 0, 0, 46],
      hihatClosed: [74, 0, 56, 48, 70, 0, 72, 0, 54, 46, 68, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 66],
      perc: [0, 0, 44, 0, 0, 0, 0, 0, 48, 0, 0, 0],
    },
    drums44: {
      kick: [106, 0, 0, 0, 0, 0, 0, 68, 0, 0, 92, 0, 0, 0, 0, 58],
      snare: [0, 0, 0, 0, 98, 0, 0, 42, 0, 40, 0, 0, 100, 0, 0, 0],
      hihatClosed: [76, 0, 58, 42, 72, 0, 56, 0, 74, 0, 54, 44, 72, 0, 58, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 68, 0],
      perc: [0, 0, 0, 48, 0, 0, 0, 0, 0, 0, 0, 44, 0, 0, 0, 0],
    },
    bass68: makeBass(
      [1, null, null, null, 3, null, 5, null, null, 7, null, null],
      [98, 0, 0, 0, 74, 0, 88, 0, 0, 76, 0, 0],
      3
    ),
    bass44: makeBass(
      [1, null, null, null, null, null, 3, null, 5, null, 1, null, null, 7, null, null],
      [100, 0, 0, 0, 0, 0, 76, 0, 90, 0, 82, 0, 0, 72, 0, 0],
      3
    ),
    synth68: makeSynth([88, 0, 0, 0, 0, 0, 78, 0, 0, 62, 0, 0], 5, 'chord'),
    synth44: makeSynth([90, 0, 0, 0, 0, 0, 62, 0, 82, 0, 0, 0, 0, 0, 60, 0], 6, 'chord'),
    microTimingMs: { snare: 6.5, hihatClosed: 2.5, bass: 3, keys: 4 },
    velocityProfile: { accentBoost: 8, ghostScale: 0.82, bassVariation: 10 },
  },
  {
    schemaVersion: 1,
    id: 'city-pop',
    name: 'City Pop',
    tag: '80s Groove',
    defaultSig: '4/4',
    bpm: 112,
    key: 'D',
    swing: 18,
    density: 78,
    chords: ['IVmaj7', 'V6', 'iiim7', 'vim7'],
    defaultPatches: {
      bass: 'indie-pick',
      keys: 'rhodes-ep',
    },
    drums68: {
      kick: [112, 0, 0, 78, 0, 0, 94, 0, 0, 80, 0, 0],
      snare: [0, 0, 0, 102, 0, 48, 0, 0, 0, 108, 0, 50],
      hihatClosed: [94, 62, 78, 86, 62, 74, 92, 60, 78, 86, 62, 70],
      hihatOpen: [0, 0, 0, 0, 0, 78, 0, 0, 0, 0, 0, 82],
      perc: [0, 0, 72, 0, 0, 0, 0, 0, 76, 0, 62, 0],
    },
    drums44: {
      kick: [114, 0, 0, 68, 0, 0, 82, 0, 108, 0, 74, 0, 0, 0, 80, 0],
      snare: [0, 0, 0, 0, 110, 0, 0, 54, 0, 46, 0, 0, 112, 0, 0, 56],
      hihatClosed: [92, 58, 76, 56, 88, 56, 78, 58, 92, 58, 76, 56, 86, 58, 74, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0, 88],
      perc: [0, 0, 68, 0, 0, 0, 0, 0, 0, 0, 72, 0, 0, 60, 0, 0],
    },
    bass68: makeBass(
      [1, null, 8, 5, null, 3, 1, null, 7, 5, null, 8],
      [110, 0, 84, 92, 0, 80, 102, 0, 86, 94, 0, 88],
      1,
      [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1]
    ),
    bass44: makeBass(
      [1, null, 8, 1, null, 5, 7, null, 1, null, 8, 5, null, 3, 5, null],
      [112, 0, 88, 82, 0, 96, 84, 0, 104, 0, 88, 92, 0, 82, 90, 0],
      1,
      [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]
    ),
    synth68: makeSynth([96, 0, 70, 0, 84, 0, 92, 0, 72, 0, 86, 0], 2, 'chord'),
    synth44: makeSynth([96, 0, 72, 0, 0, 0, 88, 0, 0, 0, 78, 0, 90, 0, 72, 0], 2, 'chord'),
    microTimingMs: { snare: 3.5, hihatClosed: -2, bass: -1, keys: 1 },
    velocityProfile: { accentBoost: 12, ghostScale: 0.9, bassVariation: 7 },
  },
  {
    schemaVersion: 1,
    id: 'shoegaze',
    name: 'Shoegaze',
    tag: 'Indie Wash',
    defaultSig: '6/8',
    bpm: 128,
    key: 'G',
    swing: 8,
    density: 82,
    chords: ['Imaj7', 'iiim7', 'IVmaj7', 'Iadd9'],
    defaultPatches: {
      bass: 'indie-pick',
      keys: 'dream-pad',
    },
    drums68: {
      kick: [116, 0, 78, 0, 0, 74, 102, 0, 88, 0, 72, 0],
      snare: [0, 0, 0, 0, 0, 56, 112, 0, 0, 0, 0, 62],
      hihatClosed: [90, 70, 76, 84, 68, 76, 88, 68, 74, 84, 68, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 92],
      perc: [82, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0],
    },
    drums44: {
      kick: [116, 0, 82, 0, 0, 0, 88, 0, 112, 0, 80, 0, 0, 0, 86, 0],
      snare: [0, 0, 0, 0, 112, 0, 0, 58, 0, 0, 0, 0, 114, 0, 0, 66],
      hihatClosed: [88, 66, 74, 66, 86, 66, 74, 66, 88, 66, 74, 66, 84, 66, 0, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 94, 0],
      perc: [80, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 0, 0],
    },
    bass68: makeBass(
      [1, 1, null, 1, 5, null, 1, 1, null, 5, 3, null],
      [108, 86, 0, 94, 90, 0, 104, 84, 0, 92, 88, 0],
      2
    ),
    bass44: makeBass(
      [1, 1, 1, 1, 5, 5, 5, 5, 1, 1, 1, 1, 3, 3, 5, 5],
      [108, 82, 92, 80, 98, 80, 90, 82, 106, 82, 92, 80, 96, 84, 98, 86],
      1
    ),
    synth68: makeSynth([98, 0, 0, 78, 0, 0, 94, 0, 0, 76, 0, 0], 6, 'chord'),
    synth44: makeSynth([98, 0, 0, 0, 76, 0, 0, 0, 94, 0, 0, 0, 78, 0, 0, 0], 8, 'chord'),
    microTimingMs: { snare: 4, hihatClosed: -1, bass: 0.5, keys: 2.5 },
    velocityProfile: { accentBoost: 11, ghostScale: 0.86, bassVariation: 6 },
  },
];

function deterministicKeep(stepIndex: number, laneSeed: number, densityPct: number): boolean {
  const threshold = Math.max(0, Math.min(100, densityPct)) / 100;
  // Always keep strong downbeats if present
  if (stepIndex === 0) return true;
  const h = Math.sin((stepIndex + 1) * 12.9898 + laneSeed * 78.233) * 43758.5453;
  const frac = h - Math.floor(h);
  return frac <= Math.max(0.25, threshold);
}

export interface BlendedPatterns {
  drums: DrumPattern;
  bass: BassStep[];
  synth: SynthStep[];
  chords: string[];
  swing: number;
}

export function blendStyleDna(
  styleA: StyleDnaPack,
  styleB: StyleDnaPack,
  blendPct: number,
  sig: TimeSignature,
  densityPct: number
): BlendedPatterns {
  const ratio = Math.max(0, Math.min(100, blendPct)) / 100;
  const steps = getStepsPerBar(sig);
  const drumsA = sig === '6/8' ? styleA.drums68 : styleA.drums44;
  const drumsB = sig === '6/8' ? styleB.drums68 : styleB.drums44;
  const bassA = sig === '6/8' ? styleA.bass68 : styleA.bass44;
  const bassB = sig === '6/8' ? styleB.bass68 : styleB.bass44;
  const synthA = sig === '6/8' ? styleA.synth68 : styleA.synth44;
  const synthB = sig === '6/8' ? styleB.synth68 : styleB.synth44;

  const drums: DrumPattern = {
    kick: [],
    snare: [],
    hihatClosed: [],
    hihatOpen: [],
    perc: [],
  };

  DRUM_LANES.forEach((lane, laneIdx) => {
    const arrA = drumsA[lane.id];
    const arrB = drumsB[lane.id];
    const out: number[] = [];
    for (let i = 0; i < steps; i++) {
      const a = arrA[i] ?? 0;
      const b = arrB[i] ?? 0;
      const weighted = Math.round(a * (1 - ratio) + b * ratio);
      const keepCore = i === 0 && lane.id === 'kick';
      if (weighted >= 32) {
        if (keepCore || deterministicKeep(i, laneIdx + 1, densityPct) || weighted >= 95) {
          out.push(Math.min(127, Math.max(36, weighted)));
        } else {
          out.push(0);
        }
      } else {
        out.push(0);
      }
    }
    drums[lane.id] = out;
  });

  const bass: BassStep[] = [];
  for (let i = 0; i < steps; i++) {
    const pickB = ratio > 0.5 || (ratio > 0.25 && i % 4 === 2);
    const src = pickB ? bassB[i] : bassA[i];
    if (!src || src.degree === null) {
      bass.push({ degree: null, velocity: 0, gateSteps: 0 });
    } else if (i === 0 || deterministicKeep(i, 11, Math.max(40, densityPct))) {
      bass.push({ ...src });
    } else {
      bass.push({ degree: null, velocity: 0, gateSteps: 0 });
    }
  }

  const synth: SynthStep[] = [];
  for (let i = 0; i < steps; i++) {
    const a = synthA[i];
    const b = synthB[i];
    const src = ratio >= 0.5 ? b : a;
    const mixedVel = Math.round((a?.velocity ?? 0) * (1 - ratio) + (b?.velocity ?? 0) * ratio);
    if (mixedVel >= 28 && (i === 0 || deterministicKeep(i, 19, Math.max(35, densityPct)))) {
      synth.push({
        trigger: true,
        velocity: Math.min(127, Math.max(40, mixedVel)),
        gateSteps: src?.gateSteps ?? (sig === '6/8' ? 4 : 4),
        voiceMode: src?.voiceMode ?? 'chord',
      });
    } else {
      synth.push({ trigger: false, velocity: 0, gateSteps: 0 });
    }
  }

  const chords = ratio >= 0.5 ? [...styleB.chords] : [...styleA.chords];
  const swing = Math.round(styleA.swing * (1 - ratio) + styleB.swing * ratio);

  return { drums, bass, synth, chords, swing };
}

export function exportStyleDnaJson(pack: StyleDnaPack): string {
  const payload: StyleDnaPack = {
    schemaVersion: 1,
    id: pack.id,
    name: pack.name,
    tag: pack.tag,
    defaultSig: pack.defaultSig,
    bpm: pack.bpm,
    key: pack.key,
    swing: pack.swing,
    density: pack.density,
    chords: [...pack.chords],
    drums68: cloneDrumPattern(pack.drums68),
    drums44: cloneDrumPattern(pack.drums44),
    bass68: pack.bass68.map((s) => ({ ...s })),
    bass44: pack.bass44.map((s) => ({ ...s })),
    synth68: pack.synth68.map((s) => ({ ...s })),
    synth44: pack.synth44.map((s) => ({ ...s })),
    ...(pack.defaultPatches ? { defaultPatches: { ...pack.defaultPatches } } : {}),
    ...(pack.microTimingMs ? { microTimingMs: { ...pack.microTimingMs } } : {}),
    ...(pack.velocityProfile ? { velocityProfile: { ...pack.velocityProfile } } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function cloneDrumPattern(pattern: DrumPattern): DrumPattern {
  return {
    kick: [...pattern.kick],
    snare: [...pattern.snare],
    hihatClosed: [...pattern.hihatClosed],
    hihatOpen: [...pattern.hihatOpen],
    perc: [...pattern.perc],
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateDrumPattern(
  candidate: unknown,
  expectedLength: 12 | 16,
  fieldName: string,
  errors: string[]
): boolean {
  if (!isObject(candidate)) {
    errors.push(`${fieldName} must be an object with drum lane arrays.`);
    return false;
  }
  let valid = true;
  for (const lane of DRUM_LANES) {
    const arr = candidate[lane.id];
    if (!Array.isArray(arr) || arr.length !== expectedLength) {
      errors.push(`${fieldName}.${lane.id} must be an array of length ${expectedLength}.`);
      valid = false;
      continue;
    }
    if (!arr.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 127)) {
      errors.push(`${fieldName}.${lane.id} values must be numbers between 0 and 127.`);
      valid = false;
    }
  }
  return valid;
}

function validateBassArray(
  candidate: unknown,
  expectedLength: 12 | 16,
  fieldName: string,
  errors: string[]
): boolean {
  if (!Array.isArray(candidate) || candidate.length !== expectedLength) {
    errors.push(`${fieldName} must be an array of length ${expectedLength}.`);
    return false;
  }
  let valid = true;
  candidate.forEach((step, idx) => {
    if (!isObject(step)) {
      errors.push(`${fieldName}[${idx}] must be an object.`);
      valid = false;
      return;
    }
    const degOk = step.degree === null || (typeof step.degree === 'number' && Number.isFinite(step.degree));
    const velOk = typeof step.velocity === 'number' && step.velocity >= 0 && step.velocity <= 127;
    if (!degOk || !velOk) {
      errors.push(`${fieldName}[${idx}] requires degree (number|null) and velocity (0..127).`);
      valid = false;
    }
  });
  return valid;
}

function validateSynthArray(
  candidate: unknown,
  expectedLength: 12 | 16,
  fieldName: string,
  errors: string[]
): boolean {
  if (!Array.isArray(candidate) || candidate.length !== expectedLength) {
    errors.push(`${fieldName} must be an array of length ${expectedLength}.`);
    return false;
  }
  let valid = true;
  candidate.forEach((step, idx) => {
    if (!isObject(step)) {
      errors.push(`${fieldName}[${idx}] must be an object.`);
      valid = false;
      return;
    }
    const trigOk = typeof step.trigger === 'boolean';
    const velOk = typeof step.velocity === 'number' && step.velocity >= 0 && step.velocity <= 127;
    if (!trigOk || !velOk) {
      errors.push(`${fieldName}[${idx}] requires trigger (boolean) and velocity (0..127).`);
      valid = false;
    }
  });
  return valid;
}

export type ImportStyleDnaResult =
  | { ok: true; pack: StyleDnaPack }
  | { ok: false; errors: string[] };

export function importStyleDnaJson(raw: string): ImportStyleDnaResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`],
    };
  }

  if (!isObject(parsed)) {
    return { ok: false, errors: ['Root JSON value must be an object.'] };
  }

  const errors: string[] = [];

  for (const field of ['id', 'name', 'tag'] as const) {
    if (typeof parsed[field] !== 'string' || parsed[field].trim().length === 0) {
      errors.push(`${field} must be a non-empty string.`);
    }
  }

  if (parsed.defaultSig !== '6/8' && parsed.defaultSig !== '4/4') {
    errors.push(`defaultSig must be "6/8" or "4/4".`);
  }

  if (typeof parsed.bpm !== 'number' || !Number.isFinite(parsed.bpm) || parsed.bpm < 40 || parsed.bpm > 240) {
    errors.push(`bpm must be a number between 40 and 240.`);
  }

  if (typeof parsed.key !== 'string' || !MUSICAL_KEYS.includes(parsed.key as MusicalKey)) {
    errors.push(`key must be one of: ${MUSICAL_KEYS.join(', ')}.`);
  }

  if (typeof parsed.swing !== 'number' || !Number.isFinite(parsed.swing) || parsed.swing < 0 || parsed.swing > 100) {
    errors.push(`swing must be a number between 0 and 100.`);
  }

  if (
    typeof parsed.density !== 'number' ||
    !Number.isFinite(parsed.density) ||
    parsed.density < 0 ||
    parsed.density > 100
  ) {
    errors.push(`density must be a number between 0 and 100.`);
  }

  if (
    !Array.isArray(parsed.chords) ||
    parsed.chords.length < 1 ||
    !parsed.chords.every((c) => typeof c === 'string' && c.trim().length > 0)
  ) {
    errors.push('chords must be a non-empty array of chord strings.');
  }

  validateDrumPattern(parsed.drums68, 12, 'drums68', errors);
  validateDrumPattern(parsed.drums44, 16, 'drums44', errors);
  validateBassArray(parsed.bass68, 12, 'bass68', errors);
  validateBassArray(parsed.bass44, 16, 'bass44', errors);
  validateSynthArray(parsed.synth68, 12, 'synth68', errors);
  validateSynthArray(parsed.synth44, 16, 'synth44', errors);

  if (parsed.microTimingMs !== undefined) {
    if (!isObject(parsed.microTimingMs)) {
      errors.push('microTimingMs must be an object when provided.');
    } else {
      for (const [k, v] of Object.entries(parsed.microTimingMs)) {
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          errors.push(`microTimingMs.${k} must be a finite number.`);
        }
      }
    }
  }

  if (parsed.velocityProfile !== undefined) {
    if (!isObject(parsed.velocityProfile)) {
      errors.push('velocityProfile must be an object when provided.');
    } else {
      for (const [k, v] of Object.entries(parsed.velocityProfile)) {
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          errors.push(`velocityProfile.${k} must be a finite number.`);
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const pack: StyleDnaPack = {
    schemaVersion: 1,
    id: (parsed.id as string).trim(),
    name: (parsed.name as string).trim(),
    tag: (parsed.tag as string).trim(),
    defaultSig: parsed.defaultSig as TimeSignature,
    bpm: Math.round(parsed.bpm as number),
    key: parsed.key as MusicalKey,
    swing: Math.round(parsed.swing as number),
    density: Math.round(parsed.density as number),
    chords: (parsed.chords as string[]).map((c) => c.trim()),
    drums68: cloneDrumPattern(parsed.drums68 as DrumPattern),
    drums44: cloneDrumPattern(parsed.drums44 as DrumPattern),
    bass68: (parsed.bass68 as BassStep[]).map((s) => ({ ...s })),
    bass44: (parsed.bass44 as BassStep[]).map((s) => ({ ...s })),
    synth68: (parsed.synth68 as SynthStep[]).map((s) => ({ ...s })),
    synth44: (parsed.synth44 as SynthStep[]).map((s) => ({ ...s })),
    ...(parsed.defaultPatches && isObject(parsed.defaultPatches)
      ? {
          defaultPatches: {
            bass: BASS_PATCHES.some((p) => p.id === (parsed.defaultPatches as Record<string, unknown>).bass)
              ? ((parsed.defaultPatches as Record<string, unknown>).bass as BassPatchId)
              : 'finger-bass',
            keys: KEYS_PATCHES.some((p) => p.id === (parsed.defaultPatches as Record<string, unknown>).keys)
              ? ((parsed.defaultPatches as Record<string, unknown>).keys as KeysPatchId)
              : 'clean-guitar',
          },
        }
      : {}),
    ...(parsed.microTimingMs ? { microTimingMs: { ...(parsed.microTimingMs as MicroTimingProfile) } } : {}),
    ...(parsed.velocityProfile ? { velocityProfile: { ...(parsed.velocityProfile as VelocityProfile) } } : {}),
  };

  return { ok: true, pack };
}

export type BassStyleId =
  | 'root-steady'
  | 'indie-bounce'
  | 'walking-link'
  | 'pick-drive'
  | 'ballad-sustain'
  | 'whal-sway'
  | 'indie-funk'
  | 'slow-68-pulse';

export interface BassStyleProfile {
  id: BassStyleId;
  label: string;
  subtitle: string;
  defaultPatch: BassPatchId;
  steps68: BassStep[];
  steps44: BassStep[];
}

export const BASS_STYLE_PROFILES: BassStyleProfile[] = [
  {
    id: 'root-steady',
    label: 'Root Steady',
    subtitle: 'Warm sustained roots',
    defaultPatch: 'finger-bass',
    steps68: makeBass(
      [1, null, null, null, null, null, 1, null, null, 5, null, null],
      [100, 0, 0, 0, 0, 0, 90, 0, 0, 74, 0, 0],
      4
    ),
    steps44: makeBass(
      [1, null, null, null, null, null, null, null, 1, null, null, null, 5, null, null, null],
      [102, 0, 0, 0, 0, 0, 0, 0, 92, 0, 0, 0, 76, 0, 0, 0],
      5
    ),
  },
  {
    id: 'indie-bounce',
    label: 'Indie Bounce',
    subtitle: 'Pocket octave syncopation',
    defaultPatch: 'finger-bass',
    steps68: makeBass(
      [1, null, null, 5, null, 3, 1, null, 8, null, 7, null],
      [106, 0, 0, 78, 0, 72, 98, 0, 86, 0, 74, 0],
      2,
      [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]
    ),
    steps44: makeBass(
      [1, null, null, 5, null, null, 8, null, 1, null, 5, null, null, 3, 5, null],
      [108, 0, 0, 82, 0, 0, 88, 0, 98, 0, 84, 0, 0, 76, 78, 0],
      2,
      [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    ),
  },
  {
    id: 'walking-link',
    label: 'Walking Link',
    subtitle: 'Melodic passing lines',
    defaultPatch: 'upright-bass',
    steps68: makeBass(
      [1, null, 2, 3, null, 5, 6, null, 5, 3, null, 2],
      [100, 0, 74, 88, 0, 84, 92, 0, 82, 78, 0, 76],
      2
    ),
    steps44: makeBass(
      [1, null, null, null, 3, null, null, null, 5, null, null, null, 7, null, 6, null],
      [102, 0, 0, 0, 88, 0, 0, 0, 94, 0, 0, 0, 82, 0, 74, 0],
      3
    ),
  },
  {
    id: 'pick-drive',
    label: 'Pick Drive',
    subtitle: 'Steady 8th-note push',
    defaultPatch: 'indie-pick',
    steps68: makeBass(
      [1, null, 1, null, 5, null, 1, null, 1, null, 5, 3],
      [110, 0, 86, 0, 94, 0, 104, 0, 86, 0, 92, 78],
      1
    ),
    steps44: makeBass(
      [1, null, 1, null, 1, null, 5, null, 1, null, 1, null, 5, null, 3, null],
      [110, 0, 88, 0, 96, 0, 90, 0, 104, 0, 88, 0, 94, 0, 84, 0],
      2
    ),
  },
  {
    id: 'ballad-sustain',
    label: 'Ballad Sustain',
    subtitle: 'Soft hold + bar-end link',
    defaultPatch: 'finger-bass',
    steps68: makeBass(
      [1, null, null, null, null, null, null, null, null, 5, null, null],
      [94, 0, 0, 0, 0, 0, 0, 0, 0, 68, 0, 0],
      8
    ),
    steps44: makeBass(
      [1, null, null, null, null, null, null, null, null, null, null, null, 5, null, null, null],
      [96, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 70, 0, 0, 0],
      11
    ),
  },
  {
    id: 'whal-sway',
    label: 'Whal Sway',
    subtitle: 'Laid-back dotted pocket',
    defaultPatch: 'finger-bass',
    steps68: makeBass(
      [1, null, null, null, 5, null, 1, null, null, null, 3, null],
      [100, 0, 0, 0, 76, 0, 92, 0, 0, 0, 72, 0],
      3
    ),
    steps44: makeBass(
      [1, null, null, null, null, null, 5, null, 1, null, null, null, null, null, 3, null],
      [102, 0, 0, 0, 0, 0, 78, 0, 94, 0, 0, 0, 0, 0, 74, 0],
      4
    ),
  },
  {
    id: 'indie-funk',
    label: 'Indie Funk',
    subtitle: 'Syncopated 5th + octave',
    defaultPatch: 'indie-pick',
    steps68: makeBass(
      [1, null, 8, null, 5, null, 1, null, 8, 5, null, 7],
      [108, 0, 86, 0, 92, 0, 102, 0, 88, 78, 0, 80],
      1,
      [0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0]
    ),
    steps44: makeBass(
      [1, null, 8, null, 5, null, 1, null, 1, null, 8, null, 5, 3, 5, null],
      [110, 0, 88, 0, 94, 0, 82, 0, 104, 0, 90, 0, 92, 76, 84, 0],
      1,
      [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]
    ),
  },
  {
    id: 'slow-68-pulse',
    label: 'Slow 6/8 Pulse',
    subtitle: 'Emotional 1-4-6 swell',
    defaultPatch: 'upright-bass',
    steps68: makeBass(
      [1, null, null, 4, null, 6, 1, null, null, 5, null, null],
      [98, 0, 0, 76, 0, 82, 92, 0, 0, 78, 0, 0],
      3
    ),
    steps44: makeBass(
      [1, null, null, null, 4, null, null, null, 6, null, null, null, 5, null, null, null],
      [98, 0, 0, 0, 78, 0, 0, 0, 86, 0, 0, 0, 80, 0, 0, 0],
      4
    ),
  },
];

export type KeysStyleId =
  | 'pad-sustain'
  | 'rhythm-chop'
  | 'arpeggio'
  | 'ballad-2hand'
  | 'indie-ep-comp'
  | 'dream-sparkle'
  | 'acoustic-strum'
  | 'chorus-lush'
  | 'ballad-accomp';

export interface KeysStyleProfile {
  id: KeysStyleId;
  label: string;
  subtitle: string;
  steps68: SynthStep[];
  steps44: SynthStep[];
}

export const KEYS_STYLE_PROFILES: KeysStyleProfile[] = [
  {
    id: 'pad-sustain',
    label: 'Pad Sustain',
    subtitle: 'Whole-bar lush chords',
    steps68: makeSynth([86, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0], 6, 'chord'),
    steps44: makeSynth([88, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 0, 0], 8, 'chord'),
  },
  {
    id: 'rhythm-chop',
    label: 'Rhythm Chop',
    subtitle: 'Indie off-beat stabs',
    steps68: makeSynth([90, 0, 62, 0, 82, 0, 88, 0, 60, 0, 78, 0], 2, 'chord'),
    steps44: makeSynth([92, 0, 68, 0, 0, 0, 86, 0, 0, 0, 76, 0, 88, 0, 66, 0], 2, 'chord'),
  },
  {
    id: 'arpeggio',
    label: 'Arpeggio',
    subtitle: 'Undulating wave + rests',
    steps68: makeSynth([86, 0, 72, 0, 0, 66, 82, 0, 74, 0, 78, 0], 2, 'arp'),
    steps44: makeSynth([88, 0, 70, 0, 78, 0, 0, 64, 84, 0, 72, 0, 80, 0, 0, 66], 2, 'arp'),
  },
  {
    id: 'ballad-2hand',
    label: 'Ballad 2-Hand',
    subtitle: 'LH anchor + RH beats 2 & 4',
    steps68: makeSynth(
      [90, 0, 0, 66, 0, 0, 80, 0, 0, 68, 0, 0],
      5,
      'chord',
      ['left', undefined, undefined, 'right', undefined, undefined, 'both', undefined, undefined, 'right', undefined, undefined]
    ),
    steps44: makeSynth(
      [92, 0, 0, 0, 68, 0, 0, 0, 82, 0, 0, 0, 70, 0, 0, 0],
      6,
      'chord',
      ['left', undefined, undefined, undefined, 'right', undefined, undefined, undefined, 'both', undefined, undefined, undefined, 'right', undefined, undefined, undefined]
    ),
  },
  {
    id: 'indie-ep-comp',
    label: 'Indie EP Comp',
    subtitle: 'Syncopated Rhodes + rests',
    steps68: makeSynth(
      [90, 0, 0, 0, 70, 0, 0, 0, 82, 0, 64, 0],
      3,
      'chord',
      ['both', undefined, undefined, undefined, 'right', undefined, undefined, undefined, 'right', undefined, 'right', undefined]
    ),
    steps44: makeSynth(
      [92, 0, 0, 68, 0, 0, 76, 0, 0, 0, 80, 0, 0, 0, 66, 0],
      3,
      'chord',
      ['both', undefined, undefined, 'right', undefined, undefined, 'right', undefined, undefined, undefined, 'right', undefined, undefined, undefined, 'right', undefined]
    ),
  },
  {
    id: 'dream-sparkle',
    label: 'Dream Sparkle',
    subtitle: 'Airy high arp + low pad',
    steps68: makeSynth(
      [84, 0, 68, 0, 74, 0, 80, 0, 0, 66, 72, 0],
      3,
      'arp',
      ['left', undefined, 'right', undefined, 'right', undefined, 'right', undefined, undefined, 'right', 'right', undefined]
    ),
    steps44: makeSynth(
      [84, 0, 68, 0, 74, 0, 0, 66, 80, 0, 70, 0, 76, 0, 0, 64],
      3,
      'arp',
      ['left', undefined, 'right', undefined, 'right', undefined, undefined, 'right', 'left', undefined, 'right', undefined, 'right', undefined, undefined, 'right']
    ),
  },
  {
    id: 'acoustic-strum',
    label: 'Acoustic Strum',
    subtitle: 'Down-up-rest-up feel',
    steps68: makeSynth(
      [92, 0, 62, 0, 78, 0, 0, 68, 84, 0, 64, 0],
      2,
      'chord',
      ['both', undefined, 'right', undefined, 'right', undefined, undefined, 'right', 'both', undefined, 'right', undefined]
    ),
    steps44: makeSynth(
      [94, 0, 64, 0, 0, 0, 76, 0, 88, 0, 62, 0, 0, 0, 78, 0],
      2,
      'chord',
      ['both', undefined, 'right', undefined, undefined, undefined, 'right', undefined, 'both', undefined, 'right', undefined, undefined, undefined, 'right', undefined]
    ),
  },
  {
    id: 'chorus-lush',
    label: 'Chorus Lush',
    subtitle: 'Wide 2-hand open swell',
    steps68: makeSynth(
      [98, 0, 0, 74, 0, 0, 92, 0, 0, 78, 0, 0],
      6,
      'chord',
      ['open', undefined, undefined, 'right', undefined, undefined, 'open', undefined, undefined, 'right', undefined, undefined]
    ),
    steps44: makeSynth(
      [100, 0, 0, 0, 74, 0, 0, 0, 94, 0, 0, 0, 78, 0, 68, 0],
      7,
      'chord',
      ['open', undefined, undefined, undefined, 'right', undefined, undefined, undefined, 'open', undefined, undefined, undefined, 'right', undefined, 'right', undefined]
    ),
  },
  {
    id: 'ballad-accomp',
    label: 'Ballad Accomp',
    subtitle: 'Flowing 2-hand ballad piano',
    steps68: makeSynth(
      [92, 0, 62, 68, 0, 60, 84, 0, 66, 72, 0, 0],
      4,
      'chord',
      ['left', undefined, 'right', 'right', undefined, 'right', 'left', undefined, 'right', 'right', undefined, undefined]
    ),
    steps44: makeSynth(
      [94, 0, 60, 0, 74, 0, 66, 0, 88, 0, 62, 0, 76, 0, 0, 0],
      4,
      'chord',
      ['left', undefined, 'right', undefined, 'right', undefined, 'right', undefined, 'left', undefined, 'right', undefined, 'right', undefined, undefined, undefined]
    ),
  },
];

export interface ThaiIndieFeelPack extends StyleDnaPack {
  referenceArtists: string;
  description: string;
  recommendedGrooveFeel: 'tight' | 'laid-back-68' | 'neo-soul';
  recommendedBassStyle: BassStyleId;
  recommendedKeysStyle: KeysStyleId;
}

export const THAI_INDIE_FEELS: ThaiIndieFeelPack[] = [
  {
    schemaVersion: 1,
    id: 'indie-chill',
    name: 'Indie Chill',
    tag: 'Warm Pocket',
    referenceArtists: 'Whal & Dolph / SERIOUS BACON',
    description: 'Warm laid-back 4/4 pocket with soft rimshot texture',
    defaultSig: '4/4',
    bpm: 88,
    key: 'C',
    swing: 18,
    density: 62,
    chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
    recommendedGrooveFeel: 'neo-soul',
    recommendedBassStyle: 'indie-bounce',
    recommendedKeysStyle: 'pad-sustain',
    defaultPatches: { bass: 'finger-bass', keys: 'rhodes-ep' },
    drums68: {
      kick: [100, 0, 0, 0, 0, 60, 0, 0, 82, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 88, 0, 0, 0, 0, 0],
      hihatClosed: [74, 0, 56, 0, 68, 0, 74, 0, 54, 0, 64, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 62],
      perc: [0, 0, 0, 0, 0, 0, 78, 0, 0, 0, 52, 0],
    },
    drums44: {
      kick: [102, 0, 0, 0, 0, 0, 64, 0, 88, 0, 0, 0, 0, 0, 54, 0],
      snare: [0, 0, 0, 0, 84, 0, 0, 38, 0, 0, 0, 0, 88, 0, 0, 0],
      hihatClosed: [76, 0, 54, 0, 72, 0, 52, 0, 74, 0, 56, 0, 70, 0, 54, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 66, 0],
      perc: [0, 0, 0, 0, 72, 0, 0, 0, 0, 0, 0, 0, 74, 0, 0, 0],
    },
    bass68: BASS_STYLE_PROFILES[1].steps68,
    bass44: BASS_STYLE_PROFILES[1].steps44,
    synth68: KEYS_STYLE_PROFILES[0].steps68,
    synth44: KEYS_STYLE_PROFILES[0].steps44,
    microTimingMs: { snare: 5, hihatClosed: 1.5, perc: 3, bass: 2, keys: 3 },
    velocityProfile: { accentBoost: 8, ghostScale: 0.85, bassVariation: 8 },
  },
  {
    schemaVersion: 1,
    id: 'dream-pop',
    name: 'Dream Pop',
    tag: 'Airy Flow',
    referenceArtists: 'Dept / YEW',
    description: 'Airy flowing hi-hat feel with shimmering sustained chords',
    defaultSig: '4/4',
    bpm: 108,
    key: 'D',
    swing: 10,
    density: 74,
    chords: ['Dmaj7', 'Bm7', 'Gmaj7', 'A6'],
    recommendedGrooveFeel: 'neo-soul',
    recommendedBassStyle: 'indie-bounce',
    recommendedKeysStyle: 'arpeggio',
    defaultPatches: { bass: 'finger-bass', keys: 'clean-guitar' },
    drums68: {
      kick: [104, 0, 0, 0, 0, 62, 0, 0, 88, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 96, 0, 0, 0, 42, 0],
      hihatClosed: [86, 0, 64, 0, 78, 0, 84, 0, 66, 0, 74, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 78],
      perc: [0, 0, 0, 52, 0, 0, 0, 0, 0, 48, 0, 0],
    },
    drums44: {
      kick: [108, 0, 0, 0, 0, 0, 70, 0, 98, 0, 68, 0, 0, 0, 60, 0],
      snare: [0, 0, 0, 0, 98, 0, 0, 40, 0, 0, 0, 0, 102, 0, 0, 38],
      hihatClosed: [84, 48, 66, 0, 82, 46, 68, 0, 84, 48, 66, 0, 80, 46, 0, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 80, 0],
      perc: [0, 0, 0, 0, 0, 0, 52, 0, 0, 0, 0, 0, 0, 0, 48, 0],
    },
    bass68: BASS_STYLE_PROFILES[1].steps68,
    bass44: BASS_STYLE_PROFILES[1].steps44,
    synth68: KEYS_STYLE_PROFILES[2].steps68,
    synth44: KEYS_STYLE_PROFILES[2].steps44,
    microTimingMs: { snare: 3.5, hihatClosed: -1, bass: 1, keys: 2 },
    velocityProfile: { accentBoost: 10, ghostScale: 0.88, bassVariation: 7 },
  },
  {
    schemaVersion: 1,
    id: 'slow-68',
    name: 'Slow 6/8',
    tag: '6/8 Ballad',
    referenceArtists: 'Anatomy Rabbit / PURPEECH',
    description: 'Emotional 6/8 sway built for late-night indie ballads',
    defaultSig: '6/8',
    bpm: 120,
    key: 'C',
    swing: 12,
    density: 68,
    chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
    recommendedGrooveFeel: 'laid-back-68',
    recommendedBassStyle: 'root-steady',
    recommendedKeysStyle: 'pad-sustain',
    defaultPatches: { bass: 'finger-bass', keys: 'rhodes-ep' },
    drums68: {
      kick: [108, 0, 0, 0, 0, 62, 0, 0, 86, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 102, 0, 0, 0, 44, 0],
      hihatClosed: [86, 0, 64, 0, 74, 0, 84, 0, 62, 0, 68, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 78],
      perc: [0, 0, 0, 56, 0, 0, 0, 0, 0, 52, 0, 0],
    },
    drums44: {
      kick: [108, 0, 0, 0, 0, 0, 72, 0, 96, 0, 0, 0, 0, 0, 58, 0],
      snare: [0, 0, 0, 0, 102, 0, 0, 42, 0, 0, 0, 0, 104, 0, 0, 0],
      hihatClosed: [86, 0, 62, 0, 80, 0, 64, 0, 86, 0, 62, 0, 78, 0, 60, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 82, 0],
      perc: [0, 0, 0, 0, 0, 0, 56, 0, 0, 0, 0, 0, 0, 0, 52, 0],
    },
    bass68: BASS_STYLE_PROFILES[0].steps68,
    bass44: BASS_STYLE_PROFILES[0].steps44,
    synth68: KEYS_STYLE_PROFILES[0].steps68,
    synth44: KEYS_STYLE_PROFILES[0].steps44,
    microTimingMs: { snare: 4.5, hihatClosed: -1.5, bass: 1.5, keys: 2 },
    velocityProfile: { accentBoost: 10, ghostScale: 0.88, bassVariation: 8 },
  },
  {
    schemaVersion: 1,
    id: 'acoustic-pop',
    name: 'Acoustic Pop',
    tag: 'Rimshot Groove',
    referenceArtists: 'fellow fellow',
    description: 'Gentle acoustic rimshot pulse with crisp light hats',
    defaultSig: '4/4',
    bpm: 96,
    key: 'G',
    swing: 14,
    density: 58,
    chords: ['Gmaj7', 'Em7', 'Cmaj7', 'D6'],
    recommendedGrooveFeel: 'neo-soul',
    recommendedBassStyle: 'walking-link',
    recommendedKeysStyle: 'rhythm-chop',
    defaultPatches: { bass: 'upright-bass', keys: 'clean-guitar' },
    drums68: {
      kick: [98, 0, 0, 0, 0, 0, 82, 0, 0, 0, 56, 0],
      snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      hihatClosed: [74, 0, 54, 0, 62, 0, 72, 0, 54, 0, 60, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 58],
      perc: [0, 0, 0, 66, 0, 0, 92, 0, 0, 0, 58, 0],
    },
    drums44: {
      kick: [100, 0, 0, 0, 0, 0, 62, 0, 92, 0, 0, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      hihatClosed: [78, 0, 52, 0, 70, 0, 50, 0, 76, 0, 52, 0, 68, 0, 50, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 64, 0],
      perc: [0, 0, 0, 0, 96, 0, 0, 48, 0, 0, 0, 0, 98, 0, 0, 44],
    },
    bass68: BASS_STYLE_PROFILES[2].steps68,
    bass44: BASS_STYLE_PROFILES[2].steps44,
    synth68: KEYS_STYLE_PROFILES[1].steps68,
    synth44: KEYS_STYLE_PROFILES[1].steps44,
    microTimingMs: { perc: 3.5, hihatClosed: 1, bass: 1.5, keys: 2 },
    velocityProfile: { accentBoost: 9, ghostScale: 0.86, bassVariation: 8 },
  },
  {
    schemaVersion: 1,
    id: 'indie-groove',
    name: 'Indie Groove',
    tag: 'Tight Sync',
    referenceArtists: 'Modern Thai Indie',
    description: 'Tight syncopated pocket with bouncy ghost notes & bass',
    defaultSig: '4/4',
    bpm: 114,
    key: 'A',
    swing: 22,
    density: 78,
    chords: ['Amaj7', 'F#m7', 'Dmaj7', 'E6'],
    recommendedGrooveFeel: 'tight',
    recommendedBassStyle: 'indie-bounce',
    recommendedKeysStyle: 'rhythm-chop',
    defaultPatches: { bass: 'finger-bass', keys: 'rhodes-ep' },
    drums68: {
      kick: [110, 0, 0, 74, 0, 0, 92, 0, 0, 78, 0, 0],
      snare: [0, 0, 0, 100, 0, 46, 0, 0, 0, 106, 0, 48],
      hihatClosed: [92, 60, 76, 84, 60, 72, 90, 58, 76, 84, 60, 68],
      hihatOpen: [0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 80],
      perc: [0, 0, 64, 0, 0, 0, 0, 0, 68, 0, 56, 0],
    },
    drums44: {
      kick: [112, 0, 0, 68, 0, 0, 84, 0, 106, 0, 72, 0, 0, 0, 76, 0],
      snare: [0, 0, 0, 0, 108, 0, 0, 48, 0, 42, 0, 0, 110, 0, 0, 52],
      hihatClosed: [90, 56, 74, 54, 86, 54, 76, 56, 90, 56, 74, 54, 84, 56, 0, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 84, 0],
      perc: [0, 0, 62, 0, 0, 0, 0, 0, 0, 0, 66, 0, 0, 56, 0, 0],
    },
    bass68: BASS_STYLE_PROFILES[1].steps68,
    bass44: BASS_STYLE_PROFILES[1].steps44,
    synth68: KEYS_STYLE_PROFILES[1].steps68,
    synth44: KEYS_STYLE_PROFILES[1].steps44,
    microTimingMs: { snare: 2.5, hihatClosed: -1.5, bass: -0.5, keys: 1 },
    velocityProfile: { accentBoost: 11, ghostScale: 0.9, bassVariation: 7 },
  },
  {
    schemaVersion: 1,
    id: 'pop-rock-chorus',
    name: 'Pop-Rock',
    tag: 'Driving Chorus',
    referenceArtists: 'Full-Kit Indie Chorus',
    description: 'Driving full-kit open-hat chorus energy for big hooks',
    defaultSig: '4/4',
    bpm: 122,
    key: 'E',
    swing: 6,
    density: 86,
    chords: ['Emaj7', 'C#m7', 'Amaj7', 'B6'],
    recommendedGrooveFeel: 'tight',
    recommendedBassStyle: 'pick-drive',
    recommendedKeysStyle: 'pad-sustain',
    defaultPatches: { bass: 'indie-pick', keys: 'grand-piano' },
    drums68: {
      kick: [116, 0, 78, 0, 0, 74, 102, 0, 88, 0, 72, 0],
      snare: [0, 0, 0, 0, 0, 52, 112, 0, 0, 0, 0, 58],
      hihatClosed: [88, 66, 74, 82, 66, 74, 86, 66, 72, 82, 66, 0],
      hihatOpen: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 92],
      perc: [74, 0, 0, 0, 0, 0, 68, 0, 0, 0, 0, 0],
    },
    drums44: {
      kick: [116, 0, 80, 0, 0, 0, 86, 0, 112, 0, 78, 0, 0, 0, 84, 0],
      snare: [0, 0, 0, 0, 114, 0, 0, 54, 0, 0, 0, 0, 116, 0, 0, 60],
      hihatClosed: [84, 0, 0, 0, 82, 0, 0, 0, 84, 0, 0, 0, 82, 0, 0, 0],
      hihatOpen: [0, 0, 82, 0, 0, 0, 84, 0, 0, 0, 82, 0, 0, 0, 92, 0],
      perc: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    bass68: BASS_STYLE_PROFILES[3].steps68,
    bass44: BASS_STYLE_PROFILES[3].steps44,
    synth68: KEYS_STYLE_PROFILES[0].steps68,
    synth44: KEYS_STYLE_PROFILES[0].steps44,
    microTimingMs: { snare: 2, hihatClosed: -1, bass: -0.5, keys: 1 },
    velocityProfile: { accentBoost: 12, ghostScale: 0.88, bassVariation: 6 },
  },
];

export type ChordSectionType = 'verse' | 'pre-chorus' | 'chorus';

export const CHORD_SUGGESTIONS_BY_SECTION: Record<ChordSectionType, string[][]> = {
  verse: [
    ['Imaj7', 'vim7', 'IVmaj7', 'V6'],
    ['Imaj7', 'iiim7', 'vim7', 'IVmaj7'],
    ['Imaj7', 'V6', 'vim7', 'IVadd9'],
  ],
  'pre-chorus': [
    ['iim7', 'V7', 'iiim7', 'vim7'],
    ['IVmaj7', 'V6', 'iiim7', 'vim7'],
    ['vim7', 'IVmaj7', 'iim7', 'V7'],
  ],
  chorus: [
    ['IVmaj7', 'V6', 'iiim7', 'vim7'],
    ['Imaj7', 'IVmaj7', 'vim7', 'V6'],
    ['IVmaj7', 'Imaj7', 'V6', 'vim7'],
  ],
};

function transposeRomanToAbsolute(roman: string, key: MusicalKey): string {
  const trimmed = roman.trim();
  const match = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(trimmed);
  if (!match) return trimmed;
  const [, accidental, numeral, suffixRaw] = match;
  const info = ROMAN_TO_DEGREE[numeral];
  if (!info) return trimmed;
  const keySemitone = KEY_TO_SEMITONE[key] ?? 0;
  const accOffset = accidental === 'b' ? -1 : accidental === '#' ? 1 : 0;
  const targetSemitone = ((keySemitone + MAJOR_SCALE_INTERVALS[info.index] + accOffset) % 12 + 12) % 12;
  const rootName = SEMITONE_TO_FLAT_ROOT[targetSemitone];
  const suffix = suffixRaw.trim();
  if (info.isMinorDefault && !suffix.toLowerCase().startsWith('m')) {
    return `${rootName}m${suffix}`;
  }
  return `${rootName}${suffix}`;
}

export function suggestChordsForKey(
  key: MusicalKey,
  sectionType: ChordSectionType,
  variantIndex = 0
): string[] {
  const list = CHORD_SUGGESTIONS_BY_SECTION[sectionType] ?? CHORD_SUGGESTIONS_BY_SECTION.verse;
  const idx = ((Math.floor(variantIndex) % list.length) + list.length) % list.length;
  return list[idx].map((roman) => transposeRomanToAbsolute(roman, key));
}

export type KeysTensionLevel = 'clean' | 'warm' | 'lush';

export const KEYS_TENSION_OPTIONS: { id: KeysTensionLevel; label: string; subtitle: string }[] = [
  { id: 'clean', label: 'Clean', subtitle: 'Pure chord tones' },
  { id: 'warm', label: 'Warm', subtitle: 'Add9 / maj7 color' },
  { id: 'lush', label: 'Lush', subtitle: 'Add9 / 11th / 13th' },
];

function fitPitchClassInRange(pitchClass: number, minMidi: number, maxMidi: number): number {
  const pc = ((pitchClass % 12) + 12) % 12;
  let candidate = minMidi + (((pc - (minMidi % 12)) % 12) + 12) % 12;
  if (candidate > maxMidi) candidate -= 12;
  return Math.max(minMidi, Math.min(maxMidi, candidate));
}

/**
 * Enriches Keys right-hand chord MIDI notes with ballad tension colors without
 * introducing semitone clashes or touching the Bass track.
 */
export function applyKeysTensionToMidiNotes(
  midiNotes: number[],
  chord: ParsedChord,
  tension: KeysTensionLevel
): number[] {
  if (tension === 'clean' || midiNotes.length === 0) {
    return midiNotes;
  }

  const rootPc =
    ((chord.rootSemitone ?? (chord.bassMidi % 12)) % 12 + 12) % 12;
  const ivSet = new Set(chord.scaleIntervals.map((iv) => ((iv % 12) + 12) % 12));
  const hasMinorThird = ivSet.has(3);
  const hasMajorThird = ivSet.has(4);
  const hasDimFifth = ivSet.has(6) && !ivSet.has(7);
  const hasSus = (ivSet.has(2) || ivSet.has(5)) && !hasMajorThird && !hasMinorThird;
  const hasMinorSeventh = ivSet.has(10);
  const hasMajorSeventh = ivSet.has(11);
  const isDom7 = hasMajorThird && hasMinorSeventh && !hasMajorSeventh;

  const isLush = tension === 'lush';
  const minMidi = isLush ? 55 : 60;
  const maxMidi = isLush ? 84 : 81;
  const maxNotes = isLush ? 6 : 5;

  const result = midiNotes.map((n) => Math.max(minMidi, Math.min(maxMidi, n)));
  const seenPitchClasses = new Set(result.map((n) => ((n % 12) + 12) % 12));

  const tryAddInterval = (interval: number) => {
    if (result.length >= maxNotes) return;
    const pc = (rootPc + ((interval % 12) + 12) % 12) % 12;
    if (seenPitchClasses.has(pc)) return;
    // Never add maj7 on dominant 7 or dim7 chords, and avoid semitone clash with existing 7ths
    if (interval % 12 === 11 && (hasMinorSeventh || hasDimFifth)) return;
    if (interval % 12 === 10 && hasMajorSeventh) return;
    const note = fitPitchClassInRange(pc, minMidi, maxMidi);
    result.push(note);
    seenPitchClasses.add(pc);
  };

  if (hasDimFifth || hasSus) {
    // Keep suspended/diminished chords clean of clashing color additions
    return [...new Set(result)].sort((a, b) => a - b).slice(0, maxNotes);
  }

  if (isDom7) {
    tryAddInterval(14); // 9th
    if (isLush) tryAddInterval(21); // 13th
  } else if (hasMinorThird && !hasMajorThird) {
    tryAddInterval(10); // m7
    tryAddInterval(14); // 9th
    if (isLush) tryAddInterval(17); // 11th
  } else if (hasMajorThird) {
    tryAddInterval(14); // 9th
    if (!hasMajorSeventh) tryAddInterval(11); // soft maj7
    if (isLush) tryAddInterval(21); // 13th
  }

  return [...new Set(result)].sort((a, b) => a - b).slice(0, maxNotes);
}

const SEMITONE_TO_SHARP_ROOT: string[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

const SHARP_KEYS = new Set<MusicalKey>(['G', 'D', 'A', 'E', 'B', 'C']);

function pcToNoteNameForKey(pc: number, key: MusicalKey): string {
  const norm = ((pc % 12) + 12) % 12;
  return SHARP_KEYS.has(key)
    ? SEMITONE_TO_SHARP_ROOT[norm]
    : SEMITONE_TO_FLAT_ROOT[norm];
}

function getRawChordRoot(symbol: string): string {
  const m = /^([A-G][b#]?)/.exec(symbol.trim());
  return m ? m[1] : symbol.trim();
}

/**
 * Inserts classic Thai Pop Ballad passing split-bar chords (using `|`)
 * while preserving any bar that is already split.
 */
export function suggestPassingChords(bars: string[], key: MusicalKey): string[] {
  if (bars.length === 0) return [];
  const keyPc = ((KEY_TO_SEMITONE[key] ?? 0) % 12 + 12) % 12;

  return bars.map((bar, i) => {
    // Idempotency: preserve already-split bars untouched
    if (bar.includes('|') || splitBarChords(bar).length >= 2) {
      return bar;
    }

    const curSym = bar.trim();
    const nextBarRaw = bars[(i + 1) % bars.length] ?? curSym;
    const nextTokens = splitBarChords(nextBarRaw);
    const nextSym = nextTokens[0] ?? curSym;

    const cur = parseRomanChord(curSym, key);
    const next = parseRomanChord(nextSym, key);

    const curPc = ((cur.rootSemitone ?? (cur.bassMidi % 12)) % 12 + 12) % 12;
    const nextPc = ((next.rootSemitone ?? (next.bassMidi % 12)) % 12 + 12) % 12;
    const desc = ((curPc - nextPc) % 12 + 12) % 12;
    const degreeOffset = ((curPc - keyPc) % 12 + 12) % 12;
    const nextDegreeOffset = ((nextPc - keyPc) % 12 + 12) % 12;

    const curIv = new Set(cur.scaleIntervals.map((iv) => ((iv % 12) + 12) % 12));
    const nextIv = new Set(next.scaleIntervals.map((iv) => ((iv % 12) + 12) % 12));

    const isCurMinor = curIv.has(3) && !curIv.has(4) && !curIv.has(6);
    const isNextMinor = nextIv.has(3) && !nextIv.has(4) && !nextIv.has(6);
    const isCurMajor = curIv.has(4) && !curIv.has(3);
    const isNextSingle = !nextBarRaw.includes('|') && nextTokens.length === 1;

    // 1. Walk-down Slash Bass (roots descending 3 or 4 semitones)
    if (isNextSingle && (desc === 3 || desc === 4)) {
      if (isCurMajor && isNextMinor && desc === 3) {
        const fifthName = pcToNoteNameForKey(curPc + 7, key);
        const leadBassName = pcToNoteNameForKey(curPc - 1, key);
        return `${curSym} | ${fifthName}/${leadBassName}`;
      }
      if (isCurMinor && !isNextMinor && desc === 4) {
        const stepUpName = pcToNoteNameForKey(nextPc + 2, key);
        return `${curSym} | ${stepUpName}`;
      }
    }

    // 2. Chromatic Minor Walk-down (e.g. C#m -> Bm => C#m | Cm, Dm -> Cm => Dm | C#m, Bm -> Am => Bm | Bbm)
    if (isCurMinor && isNextMinor && desc === 2) {
      const passPc = (curPc - 1 + 12) % 12;
      const chromaticName =
        passPc === 1 ? 'C#' : passPc === 10 ? 'Bb' : pcToNoteNameForKey(passPc, key);
      return `${curSym} | ${chromaticName}m`;
    }

    // 3. Minor-IV Borrowed Color (major IV -> I or V)
    if (isCurMajor && degreeOffset === 5 && (nextDegreeOffset === 0 || nextDegreeOffset === 7)) {
      return `${curSym} | ${getRawChordRoot(curSym)}m`;
    }

    // 4. Sus4 Turnaround (major V on last bar or moving to I)
    if (isCurMajor && degreeOffset === 7 && (i === bars.length - 1 || nextDegreeOffset === 0)) {
      return `${getRawChordRoot(curSym)}sus4 | ${curSym}`;
    }

    return bar;
  });
}
