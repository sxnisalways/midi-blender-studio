import { describe, expect, it } from 'vitest';
import {
  ARRANGEMENT_TEMPLATES,
  buildArrangedSongSections,
  getTotalSongBars,
} from '../src/data/songSections';
import {
  BUILT_IN_PRESETS,
  CHORD_SUGGESTIONS_BY_SECTION,
  suggestChordsForKey,
} from '../src/data/styleDna';
import { buildSongSequence } from '../src/midi/patternEngine';
import {
  buildWavFilename,
  encodePcm16Wav,
  renderSequenceToWavBytes,
} from '../src/audio/wavExporter';

const preset = BUILT_IN_PRESETS[0];

const baseSongConfig = {
  timeSig: '4/4' as const,
  bpm: 100,
  key: 'C' as const,
  swing: 12,
  humanize: 30,
  bass: preset.bass44,
  synth: preset.synth44,
  bassPatch: 'finger-bass' as const,
  keysPatch: 'rhodes-ep' as const,
  seed: 4201,
};

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = start; i < start + len; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

describe('TASK-008: Arrangement Templates & Per-Section Overrides', () => {
  it('generates valid multi-section arcs for all 3 Thai Indie templates', () => {
    expect(ARRANGEMENT_TEMPLATES.map((t) => t.id)).toEqual([
      'warm-build',
      'indie-pop-fast',
      'dreamy-wash',
    ]);

    for (const tpl of ARRANGEMENT_TEMPLATES) {
      const sections = buildArrangedSongSections({
        templateId: tpl.id,
        feelId: 'indie-chill',
        key: 'F',
        baseChords: ['Fmaj7', 'Dm7', 'Bbmaj7', 'C6'],
        timeSignature: '4/4',
      });
      expect(sections.length).toBe(4);
      expect(getTotalSongBars(sections)).toBe(16);
      for (const sec of sections) {
        expect(sec.bars).toBe(4);
        expect(sec.chords.length).toBe(4);
      }
    }
  });

  it('omits drums and bass during warm-build Intro and plays full band in Chorus', () => {
    const sections = buildArrangedSongSections({
      templateId: 'warm-build',
      feelId: 'indie-chill',
      key: 'C',
      baseChords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
      timeSignature: '4/4',
    });

    const seq = buildSongSequence(sections, baseSongConfig);

    // Bars 0..3 are Intro (keys-only pad)
    const introEvents = seq.events.filter((e) => e.barIndex < 4);
    expect(introEvents.some((e) => e.track === 'keys')).toBe(true);
    expect(introEvents.some((e) => e.track === 'drums')).toBe(false);
    expect(introEvents.some((e) => e.track === 'bass')).toBe(false);

    // Bars 4..7 are Verse (gentle RIM + CHH, snare muted)
    const verseEvents = seq.events.filter((e) => e.barIndex >= 4 && e.barIndex < 8);
    expect(verseEvents.some((e) => e.track === 'drums' && e.role === 'snare')).toBe(false);
    expect(verseEvents.some((e) => e.track === 'bass')).toBe(true);
    expect(verseEvents.some((e) => e.track === 'keys')).toBe(true);

    // Bars 12..15 are Chorus (full band)
    const chorusEvents = seq.events.filter((e) => e.barIndex >= 12 && e.barIndex < 16);
    expect(chorusEvents.some((e) => e.track === 'drums')).toBe(true);
    expect(chorusEvents.some((e) => e.track === 'drums' && e.role === 'snare')).toBe(true);
    expect(chorusEvents.some((e) => e.track === 'bass')).toBe(true);
    expect(chorusEvents.some((e) => e.track === 'keys')).toBe(true);
  });
});

describe('TASK-008: Key-Aware Thai Indie Chord Suggester', () => {
  it('returns curated transposed chords across Verse, Pre-Chorus, and Chorus for multiple keys', () => {
    expect(CHORD_SUGGESTIONS_BY_SECTION.verse.length).toBe(3);
    expect(CHORD_SUGGESTIONS_BY_SECTION['pre-chorus'].length).toBe(3);
    expect(CHORD_SUGGESTIONS_BY_SECTION.chorus.length).toBe(3);

    expect(suggestChordsForKey('F', 'verse', 0)).toEqual(['Fmaj7', 'Dm7', 'Bbmaj7', 'C6']);
    expect(suggestChordsForKey('C', 'chorus', 0)).toEqual(['Fmaj7', 'G6', 'Em7', 'Am7']);
    expect(suggestChordsForKey('G', 'pre-chorus', 0)).toEqual(['Am7', 'D7', 'Bm7', 'Em7']);

    // Variant index wraps safely
    const v0 = suggestChordsForKey('D', 'verse', 0);
    const v3 = suggestChordsForKey('D', 'verse', 3);
    expect(v3).toEqual(v0);
  });
});

describe('TASK-008: Offline 44.1 kHz 16-bit PCM WAV Exporter', () => {
  it('encodes valid RIFF/WAVE header with safe clamping', () => {
    const left = new Float32Array([0, 0.5, 2.0, -2.0]);
    const right = new Float32Array([0, -0.5, 1.0, -1.0]);
    const bytes = encodePcm16Wav(left, right, 44100);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    expect(readAscii(bytes, 0, 4)).toBe('RIFF');
    expect(readAscii(bytes, 8, 4)).toBe('WAVE');
    expect(readAscii(bytes, 12, 4)).toBe('fmt ');
    expect(readAscii(bytes, 36, 4)).toBe('data');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(2); // Stereo
    expect(view.getUint32(24, true)).toBe(44100); // Sample rate
    expect(view.getUint16(34, true)).toBe(16); // Bits per sample
    expect(view.getUint32(40, true)).toBe(4 * 4); // 4 stereo 16-bit frames

    // Clamped values at frame 2 (+32767) and frame 3 (-32767)
    expect(view.getInt16(44 + 8, true)).toBe(32767);
    expect(view.getInt16(44 + 12, true)).toBe(-32767);
  });

  it('renders non-silent WAV audio and extends duration by exactly 1 bar with includeCountIn', async () => {
    const sections = buildArrangedSongSections({
      templateId: 'warm-build',
      feelId: 'indie-chill',
      key: 'C',
      baseChords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
      timeSignature: '4/4',
    });
    const seq = buildSongSequence(sections, { ...baseSongConfig, bpm: 120 });

    const sampleRate = 22050; // faster unit test while still testing exact frame math
    const wavNoCountIn = await renderSequenceToWavBytes({
      sequence: seq,
      bpm: 120,
      timeSignature: '4/4',
      targetTrack: 'all',
      includeCountIn: false,
      sampleRate,
    });
    const wavWithCountIn = await renderSequenceToWavBytes({
      sequence: seq,
      bpm: 120,
      timeSignature: '4/4',
      targetTrack: 'all',
      includeCountIn: true,
      sampleRate,
    });

    expect(readAscii(wavNoCountIn, 0, 4)).toBe('RIFF');
    expect(readAscii(wavNoCountIn, 8, 4)).toBe('WAVE');
    expect(readAscii(wavWithCountIn, 0, 4)).toBe('RIFF');
    expect(readAscii(wavWithCountIn, 8, 4)).toBe('WAVE');

    // Confirm non-silent PCM samples exist
    const view = new DataView(
      wavNoCountIn.buffer,
      wavNoCountIn.byteOffset,
      wavNoCountIn.byteLength
    );
    let maxAbs = 0;
    for (let offset = 44; offset < wavNoCountIn.byteLength; offset += 2) {
      const sample = Math.abs(view.getInt16(offset, true));
      if (sample > maxAbs) maxAbs = sample;
    }
    expect(maxAbs).toBeGreaterThan(1000);

    // At 120 BPM in 4/4, 1 bar = 2.0 seconds = 2 * sampleRate * 4 bytes
    const expectedExtraBytes = 2 * sampleRate * 4;
    const actualExtraBytes = wavWithCountIn.byteLength - wavNoCountIn.byteLength;
    expect(Math.abs(actualExtraBytes - expectedExtraBytes)).toBeLessThanOrEqual(8);

    // Check clean filename helper
    expect(
      buildWavFilename({
        targetTrack: 'all',
        timeSignature: '6/8',
        key: 'F',
        bpm: 96,
        totalBars: 16,
      })
    ).toBe('midi-blender-song-mix-6-8-F-96bpm-16bars.wav');
  });
});
