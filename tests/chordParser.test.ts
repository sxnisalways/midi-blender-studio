import { describe, expect, it } from 'vitest';
import {
  formatChordFromParts,
  parseChordProgressionText,
  parseRomanChord,
  splitChordParts,
} from '../src/data/styleDna';

describe('Editable Chord Parser & Quick Paste (TASK-004)', () => {
  it('parses Roman numerals accurately relative to active key', () => {
    const cMaj = parseRomanChord('Imaj7', 'C');
    const gMaj = parseRomanChord('Imaj7', 'G');
    expect(cMaj.bassMidi).toBe(36); // C2
    expect(gMaj.bassMidi).toBe(43); // G2
    expect(cMaj.scaleIntervals).toEqual([0, 4, 7, 11]);
  });

  it('parses absolute chord symbols accurately regardless of key', () => {
    const cmaj7 = parseRomanChord('Cmaj7', 'G');
    expect(cmaj7.bassMidi).toBe(36); // C
    expect(cmaj7.scaleIntervals).toEqual([0, 4, 7, 11]);

    const am7 = parseRomanChord('Am7', 'C');
    expect(am7.bassMidi).toBe(45); // A
    expect(am7.scaleIntervals).toEqual([0, 3, 7, 10]);

    const fmaj7 = parseRomanChord('Fmaj7', 'C');
    expect(fmaj7.bassMidi).toBe(41); // F
    expect(fmaj7.scaleIntervals).toEqual([0, 4, 7, 11]);

    const g6 = parseRomanChord('G6', 'C');
    expect(g6.bassMidi).toBe(43); // G
    expect(g6.scaleIntervals).toEqual([0, 4, 7, 9]);

    const dm9 = parseRomanChord('Dm9', 'C');
    expect(dm9.bassMidi).toBe(38); // D
    expect(dm9.scaleIntervals).toEqual([0, 3, 7, 10, 14]);

    const fm6 = parseRomanChord('Fm6', 'C');
    expect(fm6.bassMidi).toBe(41); // F
    expect(fm6.scaleIntervals).toEqual([0, 3, 7, 9]);

    const e7 = parseRomanChord('E7', 'C');
    expect(e7.bassMidi).toBe(40); // E
    expect(e7.scaleIntervals).toEqual([0, 4, 7, 10]);

    const bbadd9 = parseRomanChord('Bbadd9', 'C');
    expect(bbadd9.bassMidi).toBe(46); // Bb
    expect(bbadd9.scaleIntervals).toEqual([0, 4, 7, 14]);
  });

  it('parses Quick Paste chord lines with or without barlines', () => {
    expect(parseChordProgressionText('| Cmaj7 | Am7 | Fmaj7 | G6 |')).toEqual([
      'Cmaj7',
      'Am7',
      'Fmaj7',
      'G6',
    ]);
    expect(parseChordProgressionText('Dm9 G7 Cmaj7 A7')).toEqual([
      'Dm9',
      'G7',
      'Cmaj7',
      'A7',
    ]);
    expect(parseChordProgressionText('Imaj7, vim7, IVmaj7, V6')).toEqual([
      'Imaj7',
      'vim7',
      'IVmaj7',
      'V6',
    ]);
    expect(parseChordProgressionText('invalid_xyz --- !!!')).toEqual([]);
  });

  it('formats and splits chord parts cleanly', () => {
    expect(formatChordFromParts('C', 'maj')).toBe('C');
    expect(formatChordFromParts('A', 'm7')).toBe('Am7');
    expect(splitChordParts('Cmaj7')).toEqual({ root: 'C', quality: 'maj7', bass: '' });
    expect(splitChordParts('F#m9')).toEqual({ root: 'Gb', quality: 'm9', bass: '' });
    expect(splitChordParts('Bbadd9')).toEqual({ root: 'Bb', quality: 'add9', bass: '' });
  });
});
