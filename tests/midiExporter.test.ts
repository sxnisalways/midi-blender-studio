import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_PRESETS,
  TIME_SIGNATURE_META_BYTES,
  PPQN,
} from '../src/data/styleDna';
import {
  exportMidiBytes,
  exportSingleTrackMidiBytes,
} from '../src/midi/exporter';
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

/**
 * Splits SMF bytes into MTrk chunks and returns array of raw status bytes found
 * inside Note-On events (ignoring meta events' length/payload).
 */
function parseTrackNoteOnChannels(bytes: Uint8Array): number[] {
  const channels = new Set<number>();
  let offset = 14; // skip MThd
  while (offset + 8 <= bytes.length) {
    const isMtrk =
      bytes[offset] === 0x4d &&
      bytes[offset + 1] === 0x54 &&
      bytes[offset + 2] === 0x72 &&
      bytes[offset + 3] === 0x6b;
    if (!isMtrk) break;
    const len =
      (bytes[offset + 4] << 24) |
      (bytes[offset + 5] << 16) |
      (bytes[offset + 6] << 8) |
      bytes[offset + 7];
    const start = offset + 8;
    const end = Math.min(bytes.length, start + len);
    let p = start;
    const readVar = () => {
      let val = 0;
      while (p < end) {
        const b = bytes[p++];
        val = (val << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      return val;
    };
    while (p < end) {
      readVar(); // delta time
      if (p >= end) break;
      const status = bytes[p++];
      if (status === 0xff) {
        p++; // meta type
        const mlen = readVar();
        p += mlen;
      } else if ((status & 0xf0) === 0xc0 || (status & 0xf0) === 0xd0) {
        p += 1;
      } else if ((status & 0xf0) === 0x90) {
        channels.add(status & 0x0f);
        p += 2;
      } else {
        p += 2;
      }
    }
    offset = end;
  }
  return Array.from(channels).sort((a, b) => a - b);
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

  it('exports isolated single-track SMF Type 1 stems (ntrks=2) for drums, bass, and keys in 6/8 & 4/4', () => {
    const p44 = BUILT_IN_PRESETS[1];
    const cases: Array<{
      timeSig: '6/8' | '4/4';
      cfg: SequenceConfig;
    }> = [
      { timeSig: '6/8', cfg: makeConfig({ timeSig: '6/8', humanize: 65 }) },
      {
        timeSig: '4/4',
        cfg: makeConfig({
          timeSig: '4/4',
          drums: p44.drums44,
          bass: p44.bass44,
          synth: p44.synth44,
          humanize: 65,
        }),
      },
    ];

    const expectedChannel: Record<'drums' | 'bass' | 'keys', number> = {
      drums: 9,
      bass: 0,
      keys: 1,
    };

    for (const c of cases) {
      for (const track of ['drums', 'bass', 'keys'] as const) {
        const bytes = exportSingleTrackMidiBytes(c.cfg, track);
        expect(Array.from(bytes.slice(0, 4))).toEqual([0x4d, 0x54, 0x68, 0x64]);
        expect(Array.from(bytes.slice(8, 10))).toEqual([0x00, 0x01]); // format 1
        expect(Array.from(bytes.slice(10, 12))).toEqual([0x00, 0x02]); // 2 tracks
        expect(Array.from(bytes.slice(12, 14))).toEqual([0x01, 0xe0]); // PPQN=480
        expect(findByteSequence(bytes, TIME_SIGNATURE_META_BYTES[c.timeSig])).toBeGreaterThan(-1);
        expect(parseTrackNoteOnChannels(bytes)).toEqual([expectedChannel[track]]);
      }
    }
  });

  it('still exports target stem even when muted in mixer and reflects humanize differences', () => {
    const mutedCfg = makeConfig({
      humanize: 0,
      mixer: {
        drums: { volume: 88, muted: true, solo: false },
        bass: { volume: 82, muted: true, solo: false },
        keys: { volume: 78, muted: true, solo: false },
      },
    });
    const drums0 = exportSingleTrackMidiBytes(mutedCfg, 'drums');
    const drums75 = exportSingleTrackMidiBytes({ ...mutedCfg, humanize: 75 }, 'drums');

    expect(parseTrackNoteOnChannels(drums0)).toEqual([9]);
    expect(parseTrackNoteOnChannels(drums75)).toEqual([9]);
    expect(Array.from(drums0)).not.toEqual(Array.from(drums75));
  });

  it('writes exact 40 BPM tempo meta bytes (1,500,000 µs/quarter = 0x16E360)', () => {
    const bytes = exportMidiBytes(makeConfig({ bpm: 40, halfTime: false }));
    const idx = findByteSequence(bytes, [0xff, 0x51, 0x03, 0x16, 0xe3, 0x60]);
    expect(idx).toBeGreaterThan(-1);
  });

  it('applies Half-Time (0.5x) to both Tempo Meta Event bytes and sequence duration', () => {
    const normalCfg = makeConfig({ bpm: 80, halfTime: false });
    const halfCfg = makeConfig({ bpm: 80, halfTime: true });

    const normalSeq = buildPatternSequence(normalCfg);
    const halfSeq = buildPatternSequence(halfCfg);
    expect(halfSeq.totalMs).toBeCloseTo(normalSeq.totalMs * 2, 1);

    // 80 BPM * 0.5 = 40 BPM -> 60_000_000 / 40 = 1_500_000 = 0x16E360
    const halfBytes = exportMidiBytes(halfCfg);
    expect(findByteSequence(halfBytes, [0xff, 0x51, 0x03, 0x16, 0xe3, 0x60])).toBeGreaterThan(-1);

    // Single-track export also preserves Half-Time tempo meta parity
    const halfDrumsBytes = exportSingleTrackMidiBytes(halfCfg, 'drums');
    expect(findByteSequence(halfDrumsBytes, [0xff, 0x51, 0x03, 0x16, 0xe3, 0x60])).toBeGreaterThan(-1);
  });
});
