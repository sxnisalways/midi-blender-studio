import {
  cloneDrumPattern,
  DrumPattern,
  StyleDnaPack,
  TimeSignature,
} from './styleDna';

export type PlaybackMode = 'loop' | 'song';

export interface SongSection {
  id: string;
  name: string;
  bars: 4 | 8;
  drumPattern: DrumPattern;
  chords: string[];
  density: number; // 0..100
  autoFill: boolean;
}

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
