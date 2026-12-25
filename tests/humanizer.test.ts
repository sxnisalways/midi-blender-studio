import { describe, expect, it } from 'vitest';
import {
  humanizeNote,
  isStrummedPatch,
  msToTicks,
} from '../src/audio/humanizer';

describe('Humanizer Groove Engine', () => {
  it('returns exact zero timing offset, zero strum spread, and unchanged velocity at 0%', () => {
    const resDrum = humanizeNote({
      humanizePct: 0,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 6,
      role: 'snare',
      baseVelocity: 98,
    });
    expect(resDrum.offsetMs).toBe(0);
    expect(resDrum.offsetTicks).toBe(0);
    expect(resDrum.strumOffsetMs).toBe(0);
    expect(resDrum.strumOffsetTicks).toBe(0);
    expect(resDrum.totalOffsetMs).toBe(0);
    expect(resDrum.velocity).toBe(98);

    const resChord = humanizeNote({
      humanizePct: 0,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 0,
      role: 'keys',
      baseVelocity: 90,
      chordToneIndex: 3,
      chordSize: 4,
      keysPatch: 'clean-guitar',
    });
    expect(resChord.strumOffsetMs).toBe(0);
    expect(resChord.offsetMs).toBe(0);
    expect(resChord.velocity).toBe(90);
  });

  it('produces deterministic bounded non-zero micro-timing (±14 ms) when > 0%', () => {
    let sawNonZeroOffset = false;
    let sawVelocityChange = false;

    for (let bar = 0; bar < 4; bar++) {
      for (let step = 0; step < 12; step++) {
        const a = humanizeNote({
          humanizePct: 80,
          timeSig: '6/8',
          bpm: 120,
          barIndex: bar,
          stepIndex: step,
          role: 'kick',
          baseVelocity: 96,
          seed: 4201,
        });
        const b = humanizeNote({
          humanizePct: 80,
          timeSig: '6/8',
          bpm: 120,
          barIndex: bar,
          stepIndex: step,
          role: 'kick',
          baseVelocity: 96,
          seed: 4201,
        });

        expect(a).toEqual(b);
        expect(Math.abs(a.offsetMs)).toBeLessThanOrEqual(14);
        expect(a.velocity).toBeGreaterThanOrEqual(1);
        expect(a.velocity).toBeLessThanOrEqual(127);
        if (a.offsetMs !== 0) sawNonZeroOffset = true;
        if (a.velocity !== 96) sawVelocityChange = true;
      }
    }

    expect(sawNonZeroOffset).toBe(true);
    expect(sawVelocityChange).toBe(true);
  });

  it('applies laid-back positive pocket on snare within bounds', () => {
    for (let bar = 0; bar < 8; bar++) {
      const snare = humanizeNote({
        humanizePct: 100,
        timeSig: '4/4',
        bpm: 112,
        barIndex: bar,
        stepIndex: 4,
        role: 'snare',
        baseVelocity: 102,
      });
      expect(snare.offsetMs).toBeGreaterThan(0);
      expect(snare.offsetMs).toBeLessThanOrEqual(14);
      expect(snare.offsetTicks).toBe(msToTicks(snare.offsetMs, 112));
    }
  });

  it('accents downbeats (0 & 6 in 6/8; 0 & 8 in 4/4) and softens ghost notes', () => {
    const db68 = humanizeNote({
      humanizePct: 100,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 6,
      role: 'kick',
      baseVelocity: 90,
    });
    expect(db68.velocity).toBeGreaterThan(90);

    const db44 = humanizeNote({
      humanizePct: 100,
      timeSig: '4/4',
      bpm: 120,
      barIndex: 0,
      stepIndex: 8,
      role: 'kick',
      baseVelocity: 90,
    });
    expect(db44.velocity).toBeGreaterThan(90);

    const ghost = humanizeNote({
      humanizePct: 100,
      timeSig: '4/4',
      bpm: 120,
      barIndex: 0,
      stepIndex: 7,
      role: 'snare',
      baseVelocity: 50,
    });
    expect(ghost.velocity).toBeLessThan(50);
  });

  it('applies 12–28 ms chord strum spread only for strummed patches', () => {
    expect(isStrummedPatch('clean-guitar')).toBe(true);
    expect(isStrummedPatch('jazz-guitar')).toBe(true);
    expect(isStrummedPatch('rhodes-ep')).toBe(true);
    expect(isStrummedPatch('dream-pad')).toBe(false);

    for (const patch of ['clean-guitar', 'jazz-guitar', 'rhodes-ep'] as const) {
      const topTone = humanizeNote({
        humanizePct: 60,
        timeSig: '6/8',
        bpm: 120,
        barIndex: 0,
        stepIndex: 0,
        role: 'keys',
        baseVelocity: 90,
        chordToneIndex: 3,
        chordSize: 4,
        keysPatch: patch,
      });
      expect(topTone.strumOffsetMs).toBeGreaterThanOrEqual(12);
      expect(topTone.strumOffsetMs).toBeLessThanOrEqual(28);
    }

    const padTopTone = humanizeNote({
      humanizePct: 60,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 0,
      role: 'keys',
      baseVelocity: 90,
      chordToneIndex: 3,
      chordSize: 4,
      keysPatch: 'dream-pad',
    });
    expect(padTopTone.strumOffsetMs).toBe(0);
  });
});
