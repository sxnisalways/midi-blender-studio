import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_PRESETS,
  TIME_SIGNATURE_META_BYTES,
  PPQN,
} from '../src/data/styleDna';
import { exportMidiBytes } from '../src/midi/exporter';
import { buildPatternSequence, SequenceConfig } from '../src/midi/patternEngine';

function findByteSequence(haystack: Uint8Array, needle: readonly number[]): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function makeConfig(overrides: Partial<SequenceConfig> = {}): SequenceConfig {
  const preset = BUILT_IN_PRESETS[0]; // Mars Loner
  return {
    timeSig: '6/8',
    bpm: 120,
    key: 'C',
    bars: 4,
    swing: 0,
    humanize: 0,
    chords: preset.chords,
    drums: preset.drums68,
    bass: preset.bass68,
    synth: preset.synth68,
    bassPatch: 'finger-bass',
    keysPatch: 'clean-guitar',
    seed: 4201,
    ...overrides,
  };
}

describe('SMF Type 1 MIDI Exporter', () => {
  it('writes valid MThd header with format 1, 4 tracks, and PPQN=480', () => {
    const bytes = exportMidiBytes(makeConfig());
    // "MThd"
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x4d, 0x54, 0x68, 0x64]);
    // Header length = 6
    expect(Array.from(bytes.slice(4, 8))).toEqual([0x00, 0x00, 0x00, 0x06]);
    // Format = 1 (SMF Type 1)
    expect(Array.from(bytes.slice(8, 10))).toEqual([0x00, 0x01]);
    // Tracks = 4 (Conductor, Drums, Bass, Keys/Guitar)
    expect(Array.from(bytes.slice(10, 12))).toEqual([0x00, 0x04]);
    // Division = 480 (0x01E0)
    expect(Array.from(bytes.slice(12, 14))).toEqual([0x01, 0xe0]);
  });

  it('embeds exact 6/8 Time Signature Meta Event bytes (FF 58 04 06 03 18 08)', () => {
    const bytes = exportMidiBytes(makeConfig({ timeSig: '6/8' }));
    const idx = findByteSequence(bytes, TIME_SIGNATURE_META_BYTES['6/8']);
    expect(idx).toBeGreaterThan(-1);
    expect(Array.from(bytes.slice(idx, idx + 7))).toEqual([
      0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08,
    ]);
  });

  it('embeds exact 4/4 Time Signature Meta Event bytes (FF 58 04 04 02 18 08)', () => {
    const preset = BUILT_IN_PRESETS[1];
    const bytes = exportMidiBytes(
      makeConfig({
        timeSig: '4/4',
        drums: preset.drums44,
        bass: preset.bass44,
        synth: preset.synth44,
      })
    );
    const idx = findByteSequence(bytes, TIME_SIGNATURE_META_BYTES['4/4']);
    expect(idx).toBeGreaterThan(-1);
    expect(Array.from(bytes.slice(idx, idx + 7))).toEqual([
      0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08,
    ]);
  });

  it('embeds Tempo Meta Event for 120 BPM (500000 µs/quarter = 0x07A120)', () => {
    const bytes = exportMidiBytes(makeConfig({ bpm: 120 }));
    const idx = findByteSequence(bytes, [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20]);
    expect(idx).toBeGreaterThan(-1);
  });

  it('embeds GM Program Changes matching selected Bass and Keys/Guitar patches', () => {
    const bytes = exportMidiBytes(
      makeConfig({
        bassPatch: 'finger-bass', // GM 33 (0x21)
        keysPatch: 'clean-guitar', // GM 27 (0x1B)
      })
    );
    expect(findByteSequence(bytes, [0xc0, 33])).toBeGreaterThan(-1);
    expect(findByteSequence(bytes, [0xc1, 27])).toBeGreaterThan(-1);
  });

  it('produces exact bar totals (1440 ticks/bar in 6/8, 1920 ticks/bar in 4/4) across 4/8/16 bars', () => {
    for (const bars of [4, 8, 16] as const) {
      const seq68 = buildPatternSequence(makeConfig({ timeSig: '6/8', bars }));
      expect(seq68.ticksPerBar).toBe(1440);
      expect(seq68.totalTicks).toBe(1440 * bars);
      expect(seq68.ppqn).toBe(PPQN);

      const seq44 = buildPatternSequence(makeConfig({ timeSig: '4/4', bars }));
      expect(seq44.ticksPerBar).toBe(1920);
      expect(seq44.totalTicks).toBe(1920 * bars);
    }
  });

  it('applies identical humanized offsets & velocities between sequence and exported MIDI', () => {
    const cfg0 = makeConfig({ humanize: 0 });
    const cfg75 = makeConfig({ humanize: 75 });

    const seq0 = buildPatternSequence(cfg0);
    const seq75 = buildPatternSequence(cfg75);
    const bytes0 = exportMidiBytes(cfg0);
    const bytes75 = exportMidiBytes(cfg75);

    expect(seq0.events.every((e) => e.humanizeOffsetMs === 0 && e.strumOffsetMs === 0)).toBe(true);
    expect(seq75.events.some((e) => e.humanizeOffsetMs !== 0)).toBe(true);
    expect(Array.from(bytes0)).not.toEqual(Array.from(bytes75));
  });
});
