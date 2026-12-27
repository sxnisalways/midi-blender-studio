import { describe, expect, it } from 'vitest';
import {
  computeVoiceMovement,
  getHiHatWaveMultiplier,
  getPhraseVelocityMultiplier,
  GROOVE_FEEL_PROFILES,
  humanizeNote,
  isStrummedPatch,
  msToTicks,
  voiceLeadProgression,
} from '../src/audio/humanizer';
import { BUILT_IN_PRESETS, parseRomanChord } from '../src/data/styleDna';
import { buildPatternSequence, SequenceConfig } from '../src/midi/patternEngine';

function makeBaseConfig(overrides: Partial<SequenceConfig> = {}): SequenceConfig {
  const preset = BUILT_IN_PRESETS[0]; // Mars Loner 6/8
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

describe('Humanizer Groove Engine (v1 + v2 Band Feel)', () => {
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

  it('enforces Groove Pocket bounds for tight (±6ms), laid-back-68 (±14ms), and neo-soul (±22ms)', () => {
    expect(GROOVE_FEEL_PROFILES.tight.maxJitterMs).toBe(6);
    expect(GROOVE_FEEL_PROFILES['laid-back-68'].maxJitterMs).toBe(14);
    expect(GROOVE_FEEL_PROFILES['neo-soul'].maxJitterMs).toBe(22);

    let neoSum = 0;
    let indieSum = 0;
    const bars = 8;
    for (let bar = 0; bar < bars; bar++) {
      for (const feel of ['tight', 'laid-back-68', 'neo-soul'] as const) {
        const snare = humanizeNote({
          humanizePct: 100,
          timeSig: '4/4',
          bpm: 108,
          barIndex: bar,
          stepIndex: 4,
          role: 'snare',
          baseVelocity: 100,
          grooveFeel: feel,
        });
        expect(Math.abs(snare.offsetMs)).toBeLessThanOrEqual(
          GROOVE_FEEL_PROFILES[feel].maxJitterMs
        );
        expect(snare.offsetMs).toBeGreaterThan(0);
        if (feel === 'neo-soul') neoSum += snare.offsetMs;
        if (feel === 'laid-back-68') indieSum += snare.offsetMs;

        const hat = humanizeNote({
          humanizePct: 100,
          timeSig: '4/4',
          bpm: 108,
          barIndex: bar,
          stepIndex: 3,
          role: 'hihatClosed',
          baseVelocity: 70,
          grooveFeel: feel,
        });
        expect(Math.abs(hat.offsetMs)).toBeLessThanOrEqual(
          GROOVE_FEEL_PROFILES[feel].maxJitterMs
        );
      }
    }
    expect(neoSum / bars).toBeGreaterThan(indieSum / bars);
  });

  it('keeps 0% humanize strictly free of ghost, fill, crash, and bass passing notes', () => {
    const seq = buildPatternSequence(
      makeBaseConfig({ humanize: 0, autoFill: true, grooveFeel: 'neo-soul' })
    );
    expect(seq.events.every((e) => e.humanizeOffsetMs === 0 && e.strumOffsetMs === 0)).toBe(true);
    expect(seq.events.some((e) => e.isFill || e.isGhost || e.isPassing)).toBe(false);
  });

  it('adds Bar-4 tom/snare fill and Bar-1 crash accent when autoFill=true and humanize>0', () => {
    const seqWithFill = buildPatternSequence(
      makeBaseConfig({ humanize: 60, autoFill: true })
    );
    const bar1Crash = seqWithFill.events.filter(
      (e) => e.barIndex === 0 && e.isFill && e.midiNote === 49
    );
    const bar4Fills = seqWithFill.events.filter(
      (e) => e.barIndex === 3 && e.isFill
    );
    expect(bar1Crash.length).toBeGreaterThanOrEqual(1);
    expect(bar4Fills.length).toBeGreaterThanOrEqual(3);
    expect(bar4Fills.some((e) => e.midiNote === 47 || e.midiNote === 45)).toBe(true);

    const seqNoFill = buildPatternSequence(
      makeBaseConfig({ humanize: 60, autoFill: false })
    );
    expect(seqNoFill.events.some((e) => e.isFill)).toBe(false);
  });

  it('generates intentional snare ghost notes in 25–45 velocity range and breathing hi-hat wave', () => {
    const seq = buildPatternSequence(makeBaseConfig({ humanize: 85 }));
    const ghosts = seq.events.filter((e) => e.isGhost);
    expect(ghosts.length).toBeGreaterThan(0);
    for (const g of ghosts) {
      expect(g.role).toBe('snare');
      expect(g.velocity).toBeGreaterThanOrEqual(25);
      expect(g.velocity).toBeLessThanOrEqual(45);
    }

    expect(getHiHatWaveMultiplier(0, '6/8')).toBeGreaterThan(
      getHiHatWaveMultiplier(2, '6/8')
    );
    expect(getHiHatWaveMultiplier(2, '6/8')).toBeGreaterThan(
      getHiHatWaveMultiplier(1, '6/8')
    );
    expect(getHiHatWaveMultiplier(0, '4/4')).toBeGreaterThan(
      getHiHatWaveMultiplier(4, '4/4')
    );
    expect(getHiHatWaveMultiplier(4, '4/4')).toBeGreaterThan(
      getHiHatWaveMultiplier(2, '4/4')
    );
    expect(getHiHatWaveMultiplier(2, '4/4')).toBeGreaterThan(
      getHiHatWaveMultiplier(1, '4/4')
    );
  });

  it('reduces total semitone movement with Smooth Voice Leading', () => {
    const chords = ['Imaj7', 'vim7', 'IVmaj7', 'V6'].map((c) => parseRomanChord(c, 'C'));
    const rawMovement = chords
      .slice(1)
      .reduce((sum, c, idx) => sum + computeVoiceMovement(chords[idx].voicingMidi, c.voicingMidi), 0);

    const led = voiceLeadProgression(chords);
    const ledMovement = led
      .slice(1)
      .reduce((sum, v, idx) => sum + computeVoiceMovement(led[idx], v), 0);

    expect(ledMovement).toBeLessThan(rawMovement);
  });

  it('alternates downstroke/upstroke strums and applies 30–60 ms chord release gap', () => {
    const down0 = humanizeNote({
      humanizePct: 80,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 0,
      role: 'keys',
      baseVelocity: 90,
      chordToneIndex: 0,
      chordSize: 4,
      keysPatch: 'clean-guitar',
      strumDirection: 'down',
    });
    const down3 = humanizeNote({
      humanizePct: 80,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 0,
      role: 'keys',
      baseVelocity: 90,
      chordToneIndex: 3,
      chordSize: 4,
      keysPatch: 'clean-guitar',
      strumDirection: 'down',
    });
    const up0 = humanizeNote({
      humanizePct: 80,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 0,
      role: 'keys',
      baseVelocity: 90,
      chordToneIndex: 0,
      chordSize: 4,
      keysPatch: 'clean-guitar',
      strumDirection: 'up',
    });
    const up3 = humanizeNote({
      humanizePct: 80,
      timeSig: '6/8',
      bpm: 120,
      barIndex: 0,
      stepIndex: 0,
      role: 'keys',
      baseVelocity: 90,
      chordToneIndex: 3,
      chordSize: 4,
      keysPatch: 'clean-guitar',
      strumDirection: 'up',
    });

    expect(down0.strumOffsetMs).toBeLessThan(down3.strumOffsetMs);
    expect(up0.strumOffsetMs).toBeGreaterThan(up3.strumOffsetMs);

    const seq = buildPatternSequence(makeBaseConfig({ humanize: 80, keysPatch: 'clean-guitar' }));
    const directions = new Set(seq.events.filter((e) => e.track === 'keys').map((e) => e.strumDirection));
    expect(directions.has('down')).toBe(true);
    expect(directions.has('up')).toBe(true);

    // Ensure release gap trims notes before the next chord change (end of bar 0)
    const bar0LastKeys = seq.events.filter((e) => e.track === 'keys' && e.barIndex === 0 && e.stepIndex === 10);
    for (const ev of bar0LastKeys) {
      expect(ev.startTick + ev.durationTicks).toBeLessThan(seq.ticksPerBar);
    }
  });

  it('adds bass passing note when humanize >= 35% and omits it below 35%', () => {
    const seqLow = buildPatternSequence(makeBaseConfig({ humanize: 20 }));
    const seqHigh = buildPatternSequence(makeBaseConfig({ humanize: 50 }));
    expect(seqLow.events.some((e) => e.isPassing)).toBe(false);
    expect(seqHigh.events.some((e) => e.isPassing)).toBe(true);
  });

  it('applies gentle phrase crescendo (+0% to +10%) across Bars 1–4 and resets at Bar 5', () => {
    const b1 = getPhraseVelocityMultiplier(0, 0, 12, 100);
    const b2 = getPhraseVelocityMultiplier(1, 6, 12, 100);
    const b4End = getPhraseVelocityMultiplier(3, 11, 12, 100);
    const b5 = getPhraseVelocityMultiplier(4, 0, 12, 100);
    expect(b1).toBeCloseTo(1.0, 5);
    expect(b2).toBeGreaterThan(b1);
    expect(b4End).toBeGreaterThan(b2);
    expect(b4End).toBeLessThanOrEqual(1.1);
    expect(b5).toBeCloseTo(1.0, 5);
  });
});
