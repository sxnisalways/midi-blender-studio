import { describe, expect, it } from 'vitest';
import {
  blendStyleDna,
  BUILT_IN_PRESETS,
  DRUM_LANES,
  exportStyleDnaJson,
  importStyleDnaJson,
  parseRomanChord,
} from '../src/data/styleDna';

describe('Colab Style DNA JSON Schema v1', () => {
  it('includes all 4 required presets with both 6/8 (12-step) and 4/4 (16-step) patterns', () => {
    const ids = BUILT_IN_PRESETS.map((p) => p.id);
    expect(ids).toEqual(['mars-loner', 'bedroom-lofi', 'city-pop', 'shoegaze']);

    const mars = BUILT_IN_PRESETS[0];
    expect(mars.defaultSig).toBe('6/8');
    expect(mars.bpm).toBe(120);
    expect(mars.key).toBe('C');
    expect(mars.chords).toEqual(['Imaj7', 'vim7', 'IVmaj7', 'V6']);

    for (const preset of BUILT_IN_PRESETS) {
      for (const lane of DRUM_LANES) {
        expect(preset.drums68[lane.id]).toHaveLength(12);
        expect(preset.drums44[lane.id]).toHaveLength(16);
      }
      expect(preset.bass68).toHaveLength(12);
      expect(preset.bass44).toHaveLength(16);
      expect(preset.synth68).toHaveLength(12);
      expect(preset.synth44).toHaveLength(16);
    }
  });

  it('round-trips Style DNA JSON export and import including optional profiles', () => {
    const original = BUILT_IN_PRESETS[0];
    const json = exportStyleDnaJson(original);
    const result = importStyleDnaJson(json);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pack.id).toBe(original.id);
      expect(result.pack.schemaVersion).toBe(1);
      expect(result.pack.microTimingMs).toEqual(original.microTimingMs);
      expect(result.pack.velocityProfile).toEqual(original.velocityProfile);
      expect(result.pack.drums68.kick).toHaveLength(12);
      expect(result.pack.drums44.kick).toHaveLength(16);
    }
  });

  it('rejects malformed JSON and invalid step array lengths or metadata', () => {
    const badSyntax = importStyleDnaJson('{broken json');
    expect(badSyntax.ok).toBe(false);

    const parsed = JSON.parse(exportStyleDnaJson(BUILT_IN_PRESETS[0]));
    parsed.bpm = 999;
    parsed.defaultSig = '7/8';
    parsed.drums68.kick = [100, 0, 0]; // wrong length
    parsed.bass44 = []; // wrong length

    const res = importStyleDnaJson(JSON.stringify(parsed));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.some((e) => e.includes('bpm'))).toBe(true);
      expect(res.errors.some((e) => e.includes('defaultSig'))).toBe(true);
      expect(res.errors.some((e) => e.includes('drums68.kick'))).toBe(true);
      expect(res.errors.some((e) => e.includes('bass44'))).toBe(true);
    }
  });

  it('blends two Style DNA packs cleanly for both 6/8 and 4/4', () => {
    const blended68 = blendStyleDna(BUILT_IN_PRESETS[0], BUILT_IN_PRESETS[3], 50, '6/8', 75);
    expect(blended68.drums.kick).toHaveLength(12);
    expect(blended68.bass).toHaveLength(12);
    expect(blended68.synth).toHaveLength(12);

    const blended44 = blendStyleDna(BUILT_IN_PRESETS[1], BUILT_IN_PRESETS[2], 60, '4/4', 80);
    expect(blended44.drums.kick).toHaveLength(16);
    expect(blended44.bass).toHaveLength(16);
    expect(blended44.synth).toHaveLength(16);
  });

  it('parses Roman numeral chords into valid MIDI voicings', () => {
    const cMaj7 = parseRomanChord('Imaj7', 'C');
    expect(cMaj7.voicingMidi.length).toBeGreaterThanOrEqual(4);
    expect(cMaj7.bassMidi % 12).toBe(0); // C

    const aMin7 = parseRomanChord('vim7', 'C');
    expect(aMin7.bassMidi % 12).toBe(9); // A
  });
});
