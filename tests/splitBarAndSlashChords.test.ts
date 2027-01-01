import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_PRESETS,
  formatBarChords,
  formatChordFromParts,
  getStepsPerBar,
  parseChordProgressionText,
  parseRomanChord,
  resolveBassMidi,
  splitBarChords,
  splitChordParts,
  TimeSignature,
} from '../src/data/styleDna';
import { buildPatternSequence } from '../src/midi/patternEngine';
import { exportMidiBytes } from '../src/midi/exporter';
import { renderSequenceToWavBytes } from '../src/audio/wavExporter';

describe('Split-Bar Half-Bar Chords & Slash Chord Bass Engine (TASK-010)', () => {
  it('parses bar-line split-bar progressions and keeps slash chords intact in legacy mode', () => {
    expect(parseChordProgressionText('G D/F# | Em7 D | C Bm | Am D')).toEqual([
      'G D/F#',
      'Em7 D',
      'C Bm',
      'Am D',
    ]);

    expect(parseChordProgressionText('G / D/F# / Em7 / D')).toEqual([
      'G',
      'D/F#',
      'Em7',
      'D',
    ]);

    expect(splitBarChords('  G   D/F#  ')).toEqual(['G', 'D/F#']);
    expect(splitBarChords('G D/F# ExtraChord')).toEqual(['G', 'D/F#']);
    expect(splitBarChords('Cmaj7')).toEqual(['Cmaj7']);
    expect(formatBarChords([' G ', ' D/F# '])).toBe('G D/F#');
    expect(formatBarChords([' G ', ''])).toBe('G');
  });

  it('parses D/F# root/bass separation, formats/splits slash parts, and targets slash bass in resolveBassMidi', () => {
    const dOverFSharp = parseRomanChord('D/F#', 'G');
    expect(dOverFSharp.rootSemitone).toBe(2); // D
    expect(dOverFSharp.bassSemitone).toBe(6); // F#
    expect(dOverFSharp.bassNoteName).toBe('F#');
    expect(dOverFSharp.bassMidi % 12).toBe(6); // F#
    // Upper voicing is D major triad (D, F#, A => 2, 6, 9)
    expect(new Set(dOverFSharp.voicingMidi.map((n) => n % 12))).toEqual(new Set([2, 6, 9]));

    expect(resolveBassMidi({ degree: 1, velocity: 100 }, dOverFSharp)! % 12).toBe(6); // F#
    expect(resolveBassMidi({ degree: 8, velocity: 100 }, dOverFSharp)! % 12).toBe(6); // F# octave
    expect(resolveBassMidi({ degree: 5, velocity: 100 }, dOverFSharp)! % 12).toBe(9); // A (5th of D)

    expect(splitChordParts('D/F#')).toEqual({ root: 'D', quality: 'maj', bass: 'F#' });
    expect(splitChordParts('Am7/G')).toEqual({ root: 'A', quality: 'm7', bass: 'G' });
    expect(formatChordFromParts('D', 'maj', 'F#')).toBe('D/F#');
    expect(formatChordFromParts('D', 'maj', 'D')).toBe('D');
    expect(formatChordFromParts('A', 'm7', 'G')).toBe('Am7/G');

    const gOverB = parseRomanChord('G/B', 'G');
    expect(gOverB.rootSemitone).toBe(7); // G
    expect(gOverB.bassSemitone).toBe(11); // B
  });

  it('schedules half-bar changes, guaranteed re-triggers, and non-bleeding clamping in 4/4 and 6/8', () => {
    const preset = BUILT_IN_PRESETS[0];
    const timeSigs: TimeSignature[] = ['4/4', '6/8'];

    for (const timeSig of timeSigs) {
      const stepsPerBar = getStepsPerBar(timeSig);
      const halfStep = Math.floor(stepsPerBar / 2);
      const seq = buildPatternSequence({
        timeSig,
        bpm: 120,
        key: 'G',
        bars: 4,
        swing: 0,
        humanize: 0,
        chords: ['G D/F#', 'Em7 D', 'C Bm', 'Am D'],
        drums: timeSig === '6/8' ? preset.drums68 : preset.drums44,
        bass: timeSig === '6/8' ? preset.bass68 : preset.bass44,
        synth: timeSig === '6/8' ? preset.synth68 : preset.synth44,
        bassPatch: 'finger-bass',
        keysPatch: 'rhodes-ep',
        bassStyle: 'root-steady',
        keysStyle: 'pad-sustain',
        smoothVoiceLeading: false,
      });

      const halfBarTick = halfStep * (seq.ticksPerBar / stepsPerBar);

      // Bar 1 Bass check
      const bar1BassFirst = seq.events.filter(
        (e) => e.track === 'bass' && e.barIndex === 0 && e.stepIndex < halfStep
      );
      const bar1BassHalf = seq.events.filter(
        (e) => e.track === 'bass' && e.barIndex === 0 && e.stepIndex === halfStep
      );
      expect(bar1BassFirst.length).toBeGreaterThan(0);
      expect(bar1BassFirst[0].midiNote % 12).toBe(7); // G
      expect(bar1BassHalf.length).toBeGreaterThan(0);
      expect(bar1BassHalf[0].midiNote % 12).toBe(6); // F# (NOT D=2)

      // No first-half Bass notes bleed past halfBarTick even at humanize=0
      for (const ev of bar1BassFirst) {
        expect(ev.startTick + ev.durationTicks).toBeLessThanOrEqual(halfBarTick);
      }

      // Bar 1 Keys check
      const bar1KeysFirst = seq.events.filter(
        (e) => e.track === 'keys' && e.barIndex === 0 && e.stepIndex < halfStep
      );
      const bar1KeysHalf = seq.events.filter(
        (e) => e.track === 'keys' && e.barIndex === 0 && e.stepIndex === halfStep
      );
      expect(bar1KeysFirst.length).toBeGreaterThan(0);
      expect(bar1KeysHalf.length).toBeGreaterThan(0);
      expect(new Set(bar1KeysHalf.map((e) => e.midiNote % 12))).toEqual(new Set([2, 6, 9])); // D major

      // No first-half Keys notes bleed past halfBarTick even at humanize=0
      for (const ev of bar1KeysFirst) {
        expect(ev.startTick + ev.durationTicks).toBeLessThanOrEqual(halfBarTick);
      }
    }
  });

  it('uses slash bass as left-hand anchor in 2-hand keys styles and exports valid MIDI + WAV', async () => {
    const preset = BUILT_IN_PRESETS[0];
    const seqConfig = {
      timeSig: '4/4' as const,
      bpm: 112,
      key: 'G' as const,
      bars: 4,
      swing: 0,
      humanize: 15,
      chords: ['G D/F#', 'Em7 D', 'C Bm', 'Am D'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass' as const,
      keysPatch: 'grand-piano' as const,
      bassStyle: 'ballad-sustain' as const,
      keysStyle: 'ballad-2hand' as const,
    };
    const seq = buildPatternSequence(seqConfig);

    const halfKeys = seq.events
      .filter((e) => e.track === 'keys' && e.barIndex === 0 && e.stepIndex === 8)
      .sort((a, b) => a.midiNote - b.midiNote);
    expect(halfKeys.length).toBeGreaterThanOrEqual(2);
    expect(halfKeys[0].midiNote % 12).toBe(6); // Slash bass F# left-hand anchor

    const midBytes = exportMidiBytes(seqConfig);
    expect(String.fromCharCode(...midBytes.slice(0, 4))).toBe('MThd');
    expect(midBytes.length).toBeGreaterThan(128);

    const wavBytes = await renderSequenceToWavBytes({
      sequence: seq,
      targetTrack: 'all',
      bpm: 112,
      timeSignature: '4/4',
      sampleRate: 22050,
    });
    expect(String.fromCharCode(...wavBytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wavBytes.slice(8, 12))).toBe('WAVE');
    expect(wavBytes.length).toBeGreaterThan(44);
  });
});
