import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, getTicksPerBar } from '../src/data/styleDna';
import {
  createSectionFromSource,
  createStarterSections,
  getSectionAtBar,
  getTotalSongBars,
  reorderSections,
} from '../src/data/songSections';
import { buildSongSequence } from '../src/midi/patternEngine';
import {
  exportSingleTrackSongMidiBytes,
  exportSongMidiBytes,
} from '../src/midi/exporter';

function containsBytes(haystack: Uint8Array, needle: number[]): boolean {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

describe('Song Sections & Continuous Song MIDI Export (TASK-004)', () => {
  const preset = BUILT_IN_PRESETS[0]; // Mars Loner 6/8

  it('creates starter Intro/Verse/Chorus sections totaling 12 bars', () => {
    const sections = createStarterSections(preset, '6/8');
    expect(sections).toHaveLength(3);
    expect(sections.map((s) => s.name)).toEqual(['Intro', 'Verse', 'Chorus']);
    expect(getTotalSongBars(sections)).toBe(12);
    expect(getSectionAtBar(sections, 0)?.section.name).toBe('Intro');
    expect(getSectionAtBar(sections, 4)?.section.name).toBe('Verse');
    expect(getSectionAtBar(sections, 8)?.section.name).toBe('Chorus');
    expect(getSectionAtBar(sections, 11)?.localBar).toBe(3);
  });

  it('supports duplicating and reordering sections', () => {
    const sections = createStarterSections(preset, '4/4');
    const reordered = reorderSections(sections, 0, 1);
    expect(reordered.map((s) => s.name)).toEqual(['Verse', 'Intro', 'Chorus']);
    const dup = createSectionFromSource('Bridge', sections[1], 8);
    expect(dup.bars).toBe(8);
    expect(dup.chords).toHaveLength(8);
  });

  it('stitches Intro(4) + Verse(4) + Chorus(4) into continuous 12-bar sequence and SMF Type 1 .mid', () => {
    const sections = createStarterSections(preset, '6/8');
    const baseConfig = {
      timeSig: '6/8' as const,
      bpm: 120,
      halfTime: true,
      key: 'C' as const,
      swing: 12,
      humanize: 35,
      bass: preset.bass68,
      synth: preset.synth68,
      bassPatch: 'finger-bass' as const,
      keysPatch: 'clean-guitar' as const,
    };

    const seq = buildSongSequence(sections, baseConfig);
    const ticksPerBar = getTicksPerBar('6/8');
    expect(seq.totalTicks).toBe(ticksPerBar * 12);
    const maxBar = Math.max(...seq.events.map((e) => e.barIndex));
    expect(maxBar).toBe(11);
    expect(seq.events.some((e) => e.barIndex >= 8 && e.startTick >= ticksPerBar * 8)).toBe(true);

    const bytes = exportSongMidiBytes(sections, baseConfig);
    expect(containsBytes(bytes.slice(0, 4), [0x4d, 0x54, 0x68, 0x64])).toBe(true);
    const ntrks = (bytes[10] << 8) | bytes[11];
    expect(ntrks).toBe(4);
    // 6/8 signature meta event
    expect(containsBytes(bytes, [0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08])).toBe(true);
    // Half-time 120 * 0.5 = 60 BPM -> 1,000,000 us/quarter = 0x0F4240
    expect(containsBytes(bytes, [0xff, 0x51, 0x03, 0x0f, 0x42, 0x40])).toBe(true);

    const singleBytes = exportSingleTrackSongMidiBytes(sections, baseConfig, 'drums');
    const singleNtrks = (singleBytes[10] << 8) | singleBytes[11];
    expect(singleNtrks).toBe(2);
  });
});
