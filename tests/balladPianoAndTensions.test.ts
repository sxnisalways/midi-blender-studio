import { describe, expect, it } from 'vitest';
import {
  applyKeysTensionToMidiNotes,
  BUILT_IN_PRESETS,
  CHORD_QUALITIES,
  formatChordFromParts,
  isAbsoluteChordSymbol,
  KEYS_STYLE_PROFILES,
  parseRomanChord,
  splitBarChords,
  splitChordParts,
  suggestPassingChords,
} from '../src/data/styleDna';
import { buildPatternSequence } from '../src/midi/patternEngine';
import { exportMidiBytes } from '../src/midi/exporter';
import { renderSequenceToWavBytes } from '../src/audio/wavExporter';

describe('TASK-012: Thai Ballad Piano Accomp, Auto Piano Fills, Auto Passing Chords & Chord Tension Engine', () => {
  const preset = BUILT_IN_PRESETS[0];

  it('parses all new tension chord qualities and combined slash tensions without suffix collisions', () => {
    const expectedNew = ['sus2', 'maj9', '9', '7sus4', 'm11', '11', 'dim7'] as const;
    for (const q of expectedNew) {
      expect(CHORD_QUALITIES).toContain(q);
    }

    expect(parseRomanChord('Dsus2', 'D').scaleIntervals).toEqual([0, 2, 7]);
    expect(parseRomanChord('Amaj9', 'A').scaleIntervals).toEqual([0, 4, 7, 11, 14]);
    expect(parseRomanChord('E9', 'A').scaleIntervals).toEqual([0, 4, 7, 10, 14]);
    expect(parseRomanChord('E7sus4', 'A').scaleIntervals).toEqual([0, 5, 7, 10]);
    expect(parseRomanChord('F#m11', 'A').scaleIntervals).toEqual([0, 3, 7, 10, 14, 17]);
    expect(parseRomanChord('A11', 'A').scaleIntervals).toEqual([0, 5, 7, 10, 14]);
    expect(parseRomanChord('G#dim7', 'A').scaleIntervals).toEqual([0, 3, 6, 9]);

    for (const sym of ['Dadd9/F#', 'Esus4/G#', 'Amaj9/C#', 'E7sus4/B', 'F#m11/E']) {
      expect(isAbsoluteChordSymbol(sym)).toBe(true);
      const parts = splitChordParts(sym);
      const parsed = parseRomanChord(sym, 'A');
      expect(parsed.bassNoteName).toBe(parts.bass);
      expect(formatChordFromParts(parts.root, parts.quality, parts.bass)).toBeTruthy();
    }

    expect(splitChordParts('Amaj9/C#')).toEqual({ root: 'A', quality: 'maj9', bass: 'C#' });
    expect(splitChordParts('E7sus4/G#')).toEqual({ root: 'E', quality: '7sus4', bass: 'G#' });
    expect(splitChordParts('F#m11')).toEqual({ root: 'Gb', quality: 'm11', bass: '' });
  });

  it('applies clean/warm/lush Keys tension colors without semitone clashes and keeps Bass pitch invariant', () => {
    const aMaj = parseRomanChord('A', 'A');
    const baseTriad = [61, 64, 69]; // C#4, E4, A4

    // clean returns exact identity reference
    const cleanOut = applyKeysTensionToMidiNotes(baseTriad, aMaj, 'clean');
    expect(cleanOut).toBe(baseTriad);

    // warm adds 9th (+14 -> B=11) and soft maj7 (+11 -> G#=8) inside 60..81, <= 5 notes
    const warmOut = applyKeysTensionToMidiNotes(baseTriad, aMaj, 'warm');
    expect(warmOut.length).toBeGreaterThan(baseTriad.length);
    expect(warmOut.length).toBeLessThanOrEqual(5);
    expect(warmOut.every((n) => n >= 60 && n <= 81)).toBe(true);
    const warmPcs = new Set(warmOut.map((n) => n % 12));
    expect(warmPcs.has((9 + 2) % 12)).toBe(true); // 9th (B)
    expect(warmPcs.has((9 + 11) % 12)).toBe(true); // maj7 (G#)

    // lush extends with 13th (+21 -> F#=6) inside 55..84, <= 6 notes
    const lushOut = applyKeysTensionToMidiNotes(baseTriad, aMaj, 'lush');
    expect(lushOut.length).toBeLessThanOrEqual(6);
    expect(lushOut.every((n) => n >= 55 && n <= 84)).toBe(true);
    const lushPcs = new Set(lushOut.map((n) => n % 12));
    expect(lushPcs.has((9 + 9) % 12)).toBe(true); // 13th (F#)

    // dominant 7 never gets a clashing maj7
    const e7 = parseRomanChord('E7', 'A');
    const e7Warm = applyKeysTensionToMidiNotes([64, 68, 71, 74], e7, 'warm');
    const e7WarmPcs = new Set(e7Warm.map((n) => n % 12));
    expect(e7WarmPcs.has((4 + 11) % 12)).toBe(false); // no D# against D
    expect(e7WarmPcs.has((4 + 2) % 12)).toBe(true); // tasteful 9th (F#)

    // Bass track pitches remain 100% invariant across clean/warm/lush
    const baseCfg = {
      timeSig: '4/4' as const,
      bpm: 84,
      key: 'A' as const,
      bars: 4,
      swing: 8,
      humanize: 0,
      chords: ['A', 'F#m', 'D', 'E'],
      drums: preset.drums44,
      bass: preset.bass44,
      synth: preset.synth44,
      bassPatch: 'finger-bass' as const,
      keysPatch: 'grand-piano' as const,
      keysStyle: 'ballad-accomp' as const,
    };
    const seqClean = buildPatternSequence({ ...baseCfg, keysTension: 'clean' });
    const seqWarm = buildPatternSequence({ ...baseCfg, keysTension: 'warm' });
    const seqLush = buildPatternSequence({ ...baseCfg, keysTension: 'lush' });

    const bassClean = seqClean.events.filter((e) => e.track === 'bass').map((e) => e.midiNote);
    const bassWarm = seqWarm.events.filter((e) => e.track === 'bass').map((e) => e.midiNote);
    const bassLush = seqLush.events.filter((e) => e.track === 'bass').map((e) => e.midiNote);
    expect(bassWarm).toEqual(bassClean);
    expect(bassLush).toEqual(bassClean);
  });

  it('supports ballad-accomp in 4/4 and 6/8 plus non-bleeding keysAutoFill with MIDI/WAV parity', async () => {
    const profile = KEYS_STYLE_PROFILES.find((p) => p.id === 'ballad-accomp');
    expect(profile).toBeDefined();
    expect(profile?.label).toBe('Ballad Accomp');

    for (const timeSig of ['4/4', '6/8'] as const) {
      const cfg = {
        timeSig,
        bpm: 78,
        key: 'A' as const,
        bars: 4,
        swing: 10,
        humanize: 40,
        chords: ['A', 'F#m', 'D | Dm', 'Esus4 | E'],
        drums: timeSig === '6/8' ? preset.drums68 : preset.drums44,
        bass: timeSig === '6/8' ? preset.bass68 : preset.bass44,
        synth: timeSig === '6/8' ? preset.synth68 : preset.synth44,
        bassPatch: 'finger-bass' as const,
        keysPatch: 'grand-piano' as const,
        keysStyle: 'ballad-accomp' as const,
        keysTension: 'warm' as const,
        keysAutoFill: true,
      };
      const seq = buildPatternSequence(cfg);
      const fillNotes = seq.events.filter((e) => e.track === 'keys' && e.isFill);
      expect(fillNotes.length).toBeGreaterThanOrEqual(4);

      for (const ev of fillNotes) {
        expect(ev.velocity).toBeGreaterThanOrEqual(58);
        expect(ev.velocity).toBeLessThanOrEqual(78);
        const nextBarStartTick = (ev.barIndex + 1) * seq.ticksPerBar;
        expect(ev.startTick + ev.durationTicks).toBeLessThanOrEqual(nextBarStartTick - 15);
      }

      // Micro-roll produces non-zero strum/roll offsets on ballad-accomp right-hand chords
      const rolledKeys = seq.events.filter((e) => e.track === 'keys' && !e.isFill && e.strumOffsetMs > 0);
      expect(rolledKeys.length).toBeGreaterThan(0);

      // MIDI & WAV export parity
      const midBytes = exportMidiBytes(cfg);
      expect(String.fromCharCode(...midBytes.slice(0, 4))).toBe('MThd');
      expect(midBytes.length).toBeGreaterThan(128);

      const wavBytes = await renderSequenceToWavBytes({
        sequence: seq,
        targetTrack: 'all',
        bpm: 78,
        timeSignature: timeSig,
        sampleRate: 22050,
      });
      expect(String.fromCharCode(...wavBytes.slice(0, 4))).toBe('RIFF');
      expect(String.fromCharCode(...wavBytes.slice(8, 12))).toBe('WAVE');
      expect(wavBytes.length).toBeGreaterThan(44);
    }
  });

  it('suggests classic Thai ballad passing chords idempotently without altering already-split bars', () => {
    const out1 = suggestPassingChords(['A', 'F#m', 'D', 'E'], 'A');
    expect(out1).toEqual(['A | E/G#', 'F#m | E', 'D | Dm', 'Esus4 | E']);

    // Idempotency: re-running preserves already-split `|` bars untouched
    expect(suggestPassingChords(out1, 'A')).toEqual(out1);

    // Chromatic minor walk-down
    expect(suggestPassingChords(['C#m', 'Bm', 'A', 'E'], 'A')[0]).toBe('C#m | Cm');

    // splitBarChords handles both pipe and space forms cleanly
    expect(splitBarChords('A | E/G#')).toEqual(['A', 'E/G#']);
    expect(splitBarChords('A E/G#')).toEqual(['A', 'E/G#']);
  });
});
