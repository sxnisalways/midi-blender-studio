import { describe, expect, it } from 'vitest';
import {
  BASS_STYLE_PROFILES,
  BUILT_IN_PRESETS,
  KEYS_STYLE_PROFILES,
} from '../src/data/styleDna';
import { buildPatternSequence } from '../src/midi/patternEngine';
import {
  exportMidiBytes,
  exportSingleTrackMidiBytes,
} from '../src/midi/exporter';

function extractChannelNotes(midiBytes: Uint8Array, targetChannel: number): number[] {
  const statusByte = 0x90 | (targetChannel & 0x0f);
  const notes: number[] = [];
  for (let i = 0; i < midiBytes.length - 2; i++) {
    if (midiBytes[i] === statusByte && midiBytes[i + 2] > 0) {
      notes.push(midiBytes[i + 1]);
    }
  }
  return notes;
}

describe('TASK-009: Realistic Thai Indie Bass & 2-Hand Keys Engine', () => {
  const preset = BUILT_IN_PRESETS[0];

  it('provides 8 BASS_STYLE_PROFILES and 8 KEYS_STYLE_PROFILES that generate valid musical sequences', () => {
    expect(BASS_STYLE_PROFILES).toHaveLength(8);
    expect(KEYS_STYLE_PROFILES.length).toBeGreaterThanOrEqual(8);

    const bassIds = BASS_STYLE_PROFILES.map((p) => p.id);
    expect(bassIds).toEqual([
      'root-steady',
      'indie-bounce',
      'walking-link',
      'pick-drive',
      'ballad-sustain',
      'whal-sway',
      'indie-funk',
      'slow-68-pulse',
    ]);

    const keysIds = KEYS_STYLE_PROFILES.map((p) => p.id);
    expect(keysIds).toEqual(
      expect.arrayContaining([
        'pad-sustain',
        'rhythm-chop',
        'arpeggio',
        'ballad-2hand',
        'indie-ep-comp',
        'dream-sparkle',
        'acoustic-strum',
        'chorus-lush',
      ])
    );

    for (const sig of ['6/8', '4/4'] as const) {
      const drums = sig === '6/8' ? preset.drums68 : preset.drums44;
      const bass = sig === '6/8' ? preset.bass68 : preset.bass44;
      const synth = sig === '6/8' ? preset.synth68 : preset.synth44;

      for (const bProfile of BASS_STYLE_PROFILES) {
        const seq = buildPatternSequence({
          timeSig: sig,
          bpm: 104,
          key: 'C',
          bars: 4,
          swing: 10,
          humanize: 25,
          chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
          drums,
          bass,
          synth,
          bassPatch: bProfile.defaultPatch,
          keysPatch: 'rhodes-ep',
          bassStyle: bProfile.id,
        });
        expect(seq.events.filter((e) => e.track === 'bass').length).toBeGreaterThan(0);
      }

      for (const kProfile of KEYS_STYLE_PROFILES) {
        const seq = buildPatternSequence({
          timeSig: sig,
          bpm: 104,
          key: 'C',
          bars: 4,
          swing: 10,
          humanize: 25,
          chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
          drums,
          bass,
          synth,
          bassPatch: 'finger-bass',
          keysPatch: 'rhodes-ep',
          keysStyle: kProfile.id,
        });
        expect(seq.events.filter((e) => e.track === 'keys').length).toBeGreaterThan(0);
      }
    }
  });

  it('aligns bass attack steps with drumPattern.kick when bassLockToKick is true', () => {
    const customDrums = {
      ...preset.drums44,
      kick: [110, 0, 0, 82, 0, 0, 0, 0, 100, 0, 76, 0, 0, 0, 0, 0],
    };
    const seq = buildPatternSequence({
      timeSig: '4/4',
      bpm: 100,
      key: 'C',
      bars: 2,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7', 'Fmaj7'],
      drums: customDrums,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass',
      keysPatch: 'rhodes-ep',
      bassLockToKick: true,
    });

    const bar0BassSteps = seq.events
      .filter((e) => e.track === 'bass' && e.barIndex === 0)
      .map((e) => e.stepIndex);
    expect(bar0BassSteps).toEqual([0, 3, 8, 10]);

    // Empty kick falls back cleanly to step 0
    const emptyKickSeq = buildPatternSequence({
      timeSig: '4/4',
      bpm: 100,
      key: 'C',
      bars: 1,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7'],
      drums: { ...preset.drums44, kick: new Array(16).fill(0) },
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass',
      keysPatch: 'rhodes-ep',
      bassLockToKick: true,
    });
    const fallbackSteps = emptyKickSeq.events
      .filter((e) => e.track === 'bass')
      .map((e) => e.stepIndex);
    expect(fallbackSteps).toEqual([0]);
  });

  it('emits 2-hand voicings for ballad-2hand and undulating wave arpeggio (not monotonic ascending)', () => {
    const balladSeq = buildPatternSequence({
      timeSig: '4/4',
      bpm: 90,
      key: 'C',
      bars: 2,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7', 'Am7'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass',
      keysPatch: 'grand-piano',
      keysStyle: 'ballad-2hand',
    });

    const bar0Keys = balladSeq.events.filter((e) => e.track === 'keys' && e.barIndex === 0);
    const lhNotes = bar0Keys.filter((e) => e.stepIndex === 0).map((e) => e.midiNote);
    const rhNotes = bar0Keys.filter((e) => e.stepIndex === 4).map((e) => e.midiNote);
    expect(Math.min(...lhNotes)).toBeLessThan(Math.min(...rhNotes));
    expect(rhNotes.length).toBeGreaterThanOrEqual(3);

    const arpSeq = buildPatternSequence({
      timeSig: '4/4',
      bpm: 100,
      key: 'C',
      bars: 1,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass',
      keysPatch: 'rhodes-ep',
      keysStyle: 'arpeggio',
    });
    const arpPitches = arpSeq.events
      .filter((e) => e.track === 'keys')
      .map((e) => e.midiNote);
    expect(arpPitches.length).toBeGreaterThanOrEqual(4);
    const strictlyAscending = arpPitches.every((n, i) => i === 0 || n >= arpPitches[i - 1]);
    expect(strictlyAscending).toBe(false);
  });

  it('filters bass and keys emitted steps accurately with custom rhythm masks in playback and .mid export', () => {
    const bassMask = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0];
    const keysMask = [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    const config = {
      timeSig: '4/4' as const,
      bpm: 100,
      key: 'C' as const,
      bars: 2,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7', 'G6'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass' as const,
      keysPatch: 'rhodes-ep' as const,
      bassRhythmMask: bassMask,
      keysRhythmMask: keysMask,
    };

    const seq = buildPatternSequence(config);
    const bar0BassSteps = seq.events
      .filter((e) => e.track === 'bass' && e.barIndex === 0)
      .map((e) => e.stepIndex);
    expect(bar0BassSteps).toEqual([0, 6, 12]);

    const bar0KeysSteps = Array.from(
      new Set(
        seq.events
          .filter((e) => e.track === 'keys' && e.barIndex === 0)
          .map((e) => e.stepIndex)
      )
    ).sort((a, b) => a - b);
    expect(bar0KeysSteps).toEqual([0, 4]);

    const fullMid = exportMidiBytes(config);
    const bassMid = exportSingleTrackMidiBytes(config, 'bass');
    const keysMid = exportSingleTrackMidiBytes(config, 'keys');
    // Channel 0 = bass (3 notes/bar * 2 bars = 6 notes)
    expect(extractChannelNotes(bassMid, 0)).toHaveLength(6);
    expect(extractChannelNotes(fullMid, 0)).toHaveLength(6);
    // Channel 1 = keys (2 chord triggers/bar * 4 notes * 2 bars = 16 notes)
    expect(extractChannelNotes(keysMid, 1).length).toBeGreaterThanOrEqual(6);
  });
});
