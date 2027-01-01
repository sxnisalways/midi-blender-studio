import {
  BassStyleId,
  cloneDrumPattern,
  DrumLane,
  DrumPattern,
  KeysStyleId,
  MusicalKey,
  StyleDnaPack,
  suggestChordsForKey,
  THAI_INDIE_FEELS,
  TimeSignature,
} from './styleDna';
import type { TrackId } from '../midi/patternEngine';

export type PlaybackMode = 'loop' | 'song';

export interface SongSection {
  id: string;
  name: string;
  bars: 4 | 8;
  drumPattern: DrumPattern;
  chords: string[];
  density: number; // 0..100
  autoFill: boolean;
  mutedTracks?: Partial<Record<TrackId, boolean>>;
  mutedDrumLanes?: Partial<Record<DrumLane, boolean>>;
  bassStyle?: BassStyleId;
  keysStyle?: KeysStyleId;
}

export type ArrangementTemplateId = 'warm-build' | 'indie-pop-fast' | 'dreamy-wash';

export interface ArrangementTemplateMeta {
  id: ArrangementTemplateId;
  name: string;
  referenceArtists: string;
  description: string;
  arcSummary: string;
}

export const ARRANGEMENT_TEMPLATES: ArrangementTemplateMeta[] = [
  {
    id: 'warm-build',
    name: 'Warm Build',
    referenceArtists: 'Whal & Dolph / Anatomy Rabbit',
    description: 'Gentle emotional build from sparse keys into a full-band chorus.',
    arcSummary: 'Intro (Keys) → Verse (RIM) → Pre-Chorus (Build) → Chorus (Full)',
  },
  {
    id: 'indie-pop-fast',
    name: 'Indie Pop Fast',
    referenceArtists: 'SERIOUS BACON / fellow fellow',
    description: 'Bright upbeat bounce with driving chorus and warm wind-down.',
    arcSummary: 'Intro (Rim/Hat) → Verse (Bounce) → Chorus (Drive) → Outro (Soft)',
  },
  {
    id: 'dreamy-wash',
    name: 'Dreamy Wash',
    referenceArtists: 'Dept / YEW / PURPEECH',
    description: 'Airy arpeggiated intro flowing into lush open-hat chorus waves.',
    arcSummary: 'Intro (Arp) → Verse (Flow) → Chorus (Wide) → Outro (Fade Pad)',
  },
];

export const SECTION_NAME_TEMPLATES = [
  'Intro',
  'Verse',
  'Chorus',
  'Bridge',
  'Outro',
] as const;

let sectionCounter = 0;

export function createSectionId(name = 'sec'): string {
  sectionCounter += 1;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 12) || 'sec';
  return `${slug}-${Date.now().toString(36)}-${sectionCounter}`;
}

export function cloneSongSection(section: SongSection): SongSection {
  return {
    id: section.id,
    name: section.name,
    bars: section.bars,
    drumPattern: cloneDrumPattern(section.drumPattern),
    chords: [...section.chords],
    density: section.density,
    autoFill: section.autoFill,
    ...(section.mutedTracks ? { mutedTracks: { ...section.mutedTracks } } : {}),
    ...(section.mutedDrumLanes ? { mutedDrumLanes: { ...section.mutedDrumLanes } } : {}),
    ...(section.bassStyle ? { bassStyle: section.bassStyle } : {}),
    ...(section.keysStyle ? { keysStyle: section.keysStyle } : {}),
  };
}

export function cloneSongSections(sections: SongSection[]): SongSection[] {
  return sections.map(cloneSongSection);
}

export function resizeSectionChords(chords: string[], bars: 4 | 8): string[] {
  const safe = chords.length > 0 ? chords : ['Imaj7'];
  return Array.from({ length: bars }, (_, idx) => safe[idx % safe.length]);
}

function makeSparseIntroDrums(source: DrumPattern): DrumPattern {
  const out = cloneDrumPattern(source);
  out.snare = out.snare.map((v, i) => (i === 0 ? 0 : Math.round(v * 0.5)));
  out.hihatClosed = out.hihatClosed.map((v, i) => (i % 2 === 0 ? Math.round(v * 0.72) : 0));
  out.hihatOpen = out.hihatOpen.map(() => 0);
  out.perc = out.perc.map((v) => Math.round(v * 0.6));
  return out;
}

function makeFullChorusDrums(source: DrumPattern): DrumPattern {
  const out = cloneDrumPattern(source);
  out.kick = out.kick.map((v) => (v > 0 ? Math.min(127, Math.round(v * 1.08)) : 0));
  out.snare = out.snare.map((v) => (v > 0 ? Math.min(127, Math.round(v * 1.08)) : 0));
  out.hihatClosed = out.hihatClosed.map((v) => (v > 0 ? Math.min(127, Math.round(v * 1.05)) : 0));
  if (out.hihatOpen.length > 0 && out.hihatOpen.every((v) => v === 0)) {
    const nextOhh: number[] = [...out.hihatOpen];
    nextOhh[nextOhh.length - 1] = 84;
    out.hihatOpen = nextOhh;
  }
  return out;
}

function makeRimVerseDrums(source: DrumPattern): DrumPattern {
  const out = cloneDrumPattern(source);
  const steps = out.perc.length;
  if (out.perc.every((v) => v === 0)) {
    const nextPerc = new Array(steps).fill(0);
    if (steps === 12) {
      nextPerc[6] = 82;
    } else {
      nextPerc[4] = 84;
      nextPerc[12] = 86;
    }
    out.perc = nextPerc;
  }
  out.hihatOpen = out.hihatOpen.map(() => 0);
  return out;
}

export function createStarterSections(
  preset: StyleDnaPack,
  sig: TimeSignature
): SongSection[] {
  const baseDrums = sig === '6/8' ? preset.drums68 : preset.drums44;
  const baseChords = resizeSectionChords(preset.chords, 4);

  return [
    {
      id: createSectionId('intro'),
      name: 'Intro',
      bars: 4,
      drumPattern: makeSparseIntroDrums(baseDrums),
      chords: [...baseChords],
      density: Math.max(30, preset.density - 22),
      autoFill: true,
    },
    {
      id: createSectionId('verse'),
      name: 'Verse',
      bars: 4,
      drumPattern: cloneDrumPattern(baseDrums),
      chords: [...baseChords],
      density: preset.density,
      autoFill: true,
    },
    {
      id: createSectionId('chorus'),
      name: 'Chorus',
      bars: 4,
      drumPattern: makeFullChorusDrums(baseDrums),
      chords: [...baseChords],
      density: Math.min(100, preset.density + 14),
      autoFill: true,
    },
  ];
}

export function buildArrangedSongSections(options: {
  templateId: ArrangementTemplateId;
  feelId: string;
  key: MusicalKey;
  baseChords: string[];
  chorusChords?: string[];
  timeSignature?: TimeSignature;
}): SongSection[] {
  const feel = THAI_INDIE_FEELS.find((f) => f.id === options.feelId) ?? THAI_INDIE_FEELS[0];
  const sig: TimeSignature = options.timeSignature ?? feel.defaultSig;
  const baseDrums = sig === '6/8' ? feel.drums68 : feel.drums44;

  const fallbackVerse = suggestChordsForKey(options.key, 'verse', 0);
  const baseChords = resizeSectionChords(
    options.baseChords.length > 0 ? options.baseChords : fallbackVerse,
    4
  );
  const chorusChords = resizeSectionChords(
    options.chorusChords && options.chorusChords.length > 0
      ? options.chorusChords
      : options.baseChords.length > 0
        ? options.baseChords
        : suggestChordsForKey(options.key, 'chorus', 0),
    4
  );
  const preChorusChords = resizeSectionChords(
    suggestChordsForKey(options.key, 'pre-chorus', 0),
    4
  );

  if (options.templateId === 'indie-pop-fast') {
    return [
      {
        id: createSectionId('intro'),
        name: 'Intro',
        bars: 4,
        drumPattern: makeRimVerseDrums(baseDrums),
        chords: [...baseChords],
        density: Math.max(35, feel.density - 20),
        autoFill: false,
        mutedDrumLanes: { kick: true, snare: true, hihatOpen: true },
        bassStyle: 'root-steady',
        keysStyle: 'rhythm-chop',
      },
      {
        id: createSectionId('verse'),
        name: 'Verse',
        bars: 4,
        drumPattern: cloneDrumPattern(baseDrums),
        chords: [...baseChords],
        density: feel.density,
        autoFill: false,
        bassStyle: 'indie-bounce',
        keysStyle: 'pad-sustain',
      },
      {
        id: createSectionId('chorus'),
        name: 'Chorus',
        bars: 4,
        drumPattern: makeFullChorusDrums(baseDrums),
        chords: [...chorusChords],
        density: Math.min(100, feel.density + 16),
        autoFill: true,
        bassStyle: 'pick-drive',
        keysStyle: 'rhythm-chop',
      },
      {
        id: createSectionId('outro'),
        name: 'Outro',
        bars: 4,
        drumPattern: makeRimVerseDrums(makeSparseIntroDrums(baseDrums)),
        chords: [...baseChords],
        density: Math.max(30, feel.density - 25),
        autoFill: false,
        mutedTracks: { bass: true },
        mutedDrumLanes: { snare: true, hihatOpen: true },
        keysStyle: 'pad-sustain',
      },
    ];
  }

  if (options.templateId === 'dreamy-wash') {
    return [
      {
        id: createSectionId('intro'),
        name: 'Intro',
        bars: 4,
        drumPattern: makeSparseIntroDrums(baseDrums),
        chords: [...baseChords],
        density: Math.max(30, feel.density - 30),
        autoFill: false,
        mutedTracks: { drums: true, bass: true },
        keysStyle: 'arpeggio',
      },
      {
        id: createSectionId('verse'),
        name: 'Verse',
        bars: 4,
        drumPattern: cloneDrumPattern(baseDrums),
        chords: [...baseChords],
        density: Math.max(40, feel.density - 8),
        autoFill: false,
        mutedDrumLanes: { hihatOpen: true },
        bassStyle: 'root-steady',
        keysStyle: 'pad-sustain',
      },
      {
        id: createSectionId('chorus'),
        name: 'Chorus',
        bars: 4,
        drumPattern: makeFullChorusDrums(baseDrums),
        chords: [...chorusChords],
        density: Math.min(100, feel.density + 14),
        autoFill: true,
        bassStyle: 'walking-link',
        keysStyle: 'arpeggio',
      },
      {
        id: createSectionId('outro'),
        name: 'Outro',
        bars: 4,
        drumPattern: makeSparseIntroDrums(baseDrums),
        chords: [...baseChords],
        density: Math.max(25, feel.density - 30),
        autoFill: false,
        mutedTracks: { drums: true },
        bassStyle: 'root-steady',
        keysStyle: 'pad-sustain',
      },
    ];
  }

  // Default: 'warm-build' (Whal & Dolph / Anatomy Rabbit)
  return [
    {
      id: createSectionId('intro'),
      name: 'Intro',
      bars: 4,
      drumPattern: makeSparseIntroDrums(baseDrums),
      chords: [...baseChords],
      density: Math.max(28, feel.density - 28),
      autoFill: false,
      mutedTracks: { drums: true, bass: true },
      keysStyle: 'pad-sustain',
    },
    {
      id: createSectionId('verse'),
      name: 'Verse',
      bars: 4,
      drumPattern: makeRimVerseDrums(baseDrums),
      chords: [...baseChords],
      density: Math.max(42, feel.density - 10),
      autoFill: false,
      mutedDrumLanes: { snare: true, hihatOpen: true },
      bassStyle: 'root-steady',
      keysStyle: 'pad-sustain',
    },
    {
      id: createSectionId('pre-chorus'),
      name: 'Pre-Chorus',
      bars: 4,
      drumPattern: cloneDrumPattern(baseDrums),
      chords: [...preChorusChords],
      density: feel.density,
      autoFill: true,
      bassStyle: 'root-steady',
      keysStyle: 'rhythm-chop',
    },
    {
      id: createSectionId('chorus'),
      name: 'Chorus',
      bars: 4,
      drumPattern: makeFullChorusDrums(baseDrums),
      chords: [...chorusChords],
      density: Math.min(100, feel.density + 18),
      autoFill: true,
      bassStyle: 'indie-bounce',
      keysStyle: 'pad-sustain',
    },
  ];
}

export function createSectionFromSource(
  name: string,
  source: SongSection,
  bars: 4 | 8 = source.bars
): SongSection {
  return {
    id: createSectionId(name),
    name,
    bars,
    drumPattern: cloneDrumPattern(source.drumPattern),
    chords: resizeSectionChords(source.chords, bars),
    density: source.density,
    autoFill: source.autoFill,
    ...(source.mutedTracks ? { mutedTracks: { ...source.mutedTracks } } : {}),
    ...(source.mutedDrumLanes ? { mutedDrumLanes: { ...source.mutedDrumLanes } } : {}),
    ...(source.bassStyle ? { bassStyle: source.bassStyle } : {}),
    ...(source.keysStyle ? { keysStyle: source.keysStyle } : {}),
  };
}

export function reorderSections(
  sections: SongSection[],
  index: number,
  direction: -1 | 1
): SongSection[] {
  const target = index + direction;
  if (index < 0 || index >= sections.length || target < 0 || target >= sections.length) {
    return sections;
  }
  const next = cloneSongSections(sections);
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function getTotalSongBars(sections: SongSection[]): number {
  return sections.reduce((sum, s) => sum + s.bars, 0);
}

export function getSectionAtBar(
  sections: SongSection[],
  barIndex: number
): { section: SongSection; sectionIndex: number; localBar: number; startBar: number } | null {
  let cursor = 0;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    if (barIndex >= cursor && barIndex < cursor + s.bars) {
      return {
        section: s,
        sectionIndex: i,
        localBar: barIndex - cursor,
        startBar: cursor,
      };
    }
    cursor += s.bars;
  }
  return null;
}

export function getNextSectionTemplateName(sections: SongSection[]): string {
  const existing = new Set(sections.map((s) => s.name));
  for (const name of SECTION_NAME_TEMPLATES) {
    if (!existing.has(name)) return name;
  }
  return `Section ${sections.length + 1}`;
}

