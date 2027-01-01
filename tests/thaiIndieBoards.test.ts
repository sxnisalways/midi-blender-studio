import { describe, expect, it } from 'vitest';
import {
  BASS_STYLE_PROFILES,
  BUILT_IN_PRESETS,
  DRUM_LANES,
  DRUM_NOTE_MAP,
  KEYS_STYLE_PROFILES,
  THAI_INDIE_FEELS,
} from '../src/data/styleDna';
import { createStarterSections } from '../src/data/songSections';
import { buildPatternSequence } from '../src/midi/patternEngine';
import {
  exportMidiBytes,
  exportSingleTrackMidiBytes,
  exportSingleTrackSongMidiBytes,
  exportSongMidiBytes,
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

describe('TASK-007: RIM mapping, per-lane mute, Thai Indie feels, Bass & Keys styles', () => {
  it('maps 5th drum lane (perc) to label RIM and GM MIDI note 37 instead of 39', () => {
    const percLane = DRUM_LANES.find((l) => l.id === 'perc');
    expect(percLane?.label).toBe('RIM');
    expect(percLane?.midiNote).toBe(37);
    expect(DRUM_NOTE_MAP.perc).toBe(37);

    const preset = BUILT_IN_PRESETS[0];
    const seq = buildPatternSequence({
      timeSig: '4/4',
      bpm: 100,
      key: 'C',
      bars: 4,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass',
      keysPatch: 'rhodes-ep',
    });

    const percEvents = seq.events.filter((e) => e.track === 'drums' && e.role === 'perc');
    expect(percEvents.length).toBeGreaterThan(0);
    expect(percEvents.every((e) => e.midiNote === 37)).toBe(true);
    expect(percEvents.some((e) => e.midiNote === 39)).toBe(false);
  });

  it('excludes mutedDrumLanes from buildPatternSequence and all 4 .mid export helpers', () => {
    const preset = BUILT_IN_PRESETS[0];
    const base = {
      timeSig: '4/4' as const,
      bpm: 100,
      key: 'C' as const,
      bars: 4,
      swing: 0,
      humanize: 0,
      chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass' as const,
      keysPatch: 'rhodes-ep' as const,
    };

    const unmuted = buildPatternSequence(base);
    expect(unmuted.events.some((e) => e.track === 'drums' && e.midiNote === 37)).toBe(true);

    const mutedSeq = buildPatternSequence({ ...base, mutedDrumLanes: { perc: true } });
    expect(mutedSeq.events.some((e) => e.track === 'drums' && e.role === 'perc')).toBe(false);
    expect(mutedSeq.events.some((e) => e.track === 'drums' && e.midiNote === 37)).toBe(false);

    const fullMid = exportMidiBytes({ ...base, mutedDrumLanes: { perc: true } });
    expect(extractChannelNotes(fullMid, 9)).not.toContain(37);

    const singleMid = exportSingleTrackMidiBytes({ ...base, mutedDrumLanes: { perc: true } }, 'drums');
    expect(extractChannelNotes(singleMid, 9)).not.toContain(37);

    const sections = createStarterSections(preset, '4/4');
    const songMid = exportSongMidiBytes(sections, { ...base, mutedDrumLanes: { perc: true } });
    expect(extractChannelNotes(songMid, 9)).not.toContain(37);

    const singleSongMid = exportSingleTrackSongMidiBytes(
      sections,
      { ...base, mutedDrumLanes: { perc: true } },
      'drums'
    );
    expect(extractChannelNotes(singleSongMid, 9)).not.toContain(37);
  });

  it('generates valid sequences for all 6 THAI_INDIE_FEELS', () => {
    expect(THAI_INDIE_FEELS).toHaveLength(6);
    const ids = THAI_INDIE_FEELS.map((f) => f.id);
    expect(ids).toEqual([
      'indie-chill',
      'dream-pop',
      'slow-68',
      'acoustic-pop',
      'indie-groove',
      'pop-rock-chorus',
    ]);

    for (const feel of THAI_INDIE_FEELS) {
      const seq = buildPatternSequence({
        timeSig: feel.defaultSig,
        bpm: feel.bpm,
        key: feel.key,
        bars: 4,
        swing: feel.swing,
        humanize: 35,
        chords: feel.chords,
        drums: feel.defaultSig === '6/8' ? feel.drums68 : feel.drums44,
        bass: feel.defaultSig === '6/8' ? feel.bass68 : feel.bass44,
        synth: feel.defaultSig === '6/8' ? feel.synth68 : feel.synth44,
        bassPatch: feel.defaultPatches?.bass ?? 'finger-bass',
        keysPatch: feel.defaultPatches?.keys ?? 'rhodes-ep',
        bassStyle: feel.recommendedBassStyle,
        keysStyle: feel.recommendedKeysStyle,
        grooveFeel: feel.recommendedGrooveFeel,
      });

      expect(seq.events.filter((e) => e.track === 'drums').length).toBeGreaterThan(0);
      expect(seq.events.filter((e) => e.track === 'bass').length).toBeGreaterThan(0);
      expect(seq.events.filter((e) => e.track === 'keys').length).toBeGreaterThan(0);
    }
  });

  it('generates valid sequences for all BASS_STYLE_PROFILES and KEYS_STYLE_PROFILES', () => {
    expect(BASS_STYLE_PROFILES.length).toBeGreaterThanOrEqual(4);
    expect(KEYS_STYLE_PROFILES.length).toBeGreaterThanOrEqual(3);

    const preset = BUILT_IN_PRESETS[0];
    for (const bassProfile of BASS_STYLE_PROFILES) {
      const seq = buildPatternSequence({
        timeSig: '4/4',
        bpm: 100,
        key: 'C',
        bars: 4,
        swing: 10,
        humanize: 20,
        chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
        drums: preset.drums44,
        bass: preset.bass44,
        synth: preset.synth44,
        bassPatch: bassProfile.defaultPatch,
        keysPatch: 'rhodes-ep',
        bassStyle: bassProfile.id,
      });
      expect(seq.events.filter((e) => e.track === 'bass').length).toBeGreaterThan(0);
    }

    for (const keysProfile of KEYS_STYLE_PROFILES) {
      const seq = buildPatternSequence({
        timeSig: '4/4',
        bpm: 100,
        key: 'C',
        bars: 4,
        swing: 10,
        humanize: 0,
        chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
        drums: preset.drums44,
        bass: preset.bass44,
        synth: preset.synth44,
        bassPatch: 'finger-bass',
        keysPatch: 'rhodes-ep',
        keysStyle: keysProfile.id,
      });
      const keysEvents = seq.events.filter((e) => e.track === 'keys');
      expect(keysEvents.length).toBeGreaterThan(0);
      if (keysProfile.id === 'arpeggio') {
        const bar0Step0 = keysEvents.filter((e) => e.barIndex === 0 && e.stepIndex === 0);
        expect(bar0Step0).toHaveLength(1);
      }
    }
  });
});
