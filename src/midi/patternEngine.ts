import {
  getSwingOffsetMs,
  GrooveFeelId,
  humanizeNote,
  msToTicks,
  seededRandom,
  StrumDirection,
  ticksToMs,
  voiceLeadProgression,
} from '../audio/humanizer';
import {
  applyKeysTensionToMidiNotes,
  BASS_STYLE_PROFILES,
  BassPatchId,
  BassStep,
  BassStyleId,
  DRUM_LANES,
  DrumLane,
  DrumPattern,
  getStepsPerBar,
  getTicksPerBar,
  KEY_TO_SEMITONE,
  KEYS_STYLE_PROFILES,
  KeysPatchId,
  KeysStyleId,
  KeysTensionLevel,
  MicroTimingProfile,
  MusicalKey,
  ParsedChord,
  parseRomanChord,
  PPQN,
  resolveBassMidi,
  splitBarChords,
  SynthStep,
  TICKS_PER_STEP,
  TimeSignature,
  VelocityProfile,
} from '../data/styleDna';
import type { SongSection } from '../data/songSections';

export type TrackId = 'drums' | 'bass' | 'keys';

export interface TrackMixerState {
  volume: number; // 0..100
  muted: boolean;
  solo: boolean;
}

export interface SequenceConfig {
  timeSig: TimeSignature;
  bpm: number;
  key: MusicalKey;
  bars: number;
  swing: number;
  humanize: number;
  chords: string[];
  drums: DrumPattern;
  bass: BassStep[];
  synth: SynthStep[];
  bassPatch: BassPatchId;
  keysPatch: KeysPatchId;
  bassStyle?: BassStyleId;
  keysStyle?: KeysStyleId;
  keysTension?: KeysTensionLevel;
  keysAutoFill?: boolean;
  bassLockToKick?: boolean;
  bassRhythmMask?: number[];
  keysRhythmMask?: number[];
  mutedDrumLanes?: Partial<Record<DrumLane, boolean>>;
  seed?: number;
  ppqn?: number;
  microTimingMs?: MicroTimingProfile;
  velocityProfile?: VelocityProfile;
  mixer?: Partial<Record<TrackId, TrackMixerState>>;
  grooveFeel?: GrooveFeelId;
  autoFill?: boolean;
  smoothVoiceLeading?: boolean;
  halfTime?: boolean;
}

export const MIN_BPM = 40;
export const MAX_BPM = 200;

export function getEffectiveBpm(bpm: number, halfTime?: boolean): number {
  const clamped = clamp(bpm, MIN_BPM, MAX_BPM);
  return halfTime ? clamped * 0.5 : clamped;
}

export interface ScheduledNoteEvent {
  track: TrackId;
  channel: number; // 0-indexed MIDI channel (9 = drums, 0 = bass, 1 = keys)
  role: DrumLane | 'bass' | 'keys';
  midiNote: number;
  velocity: number;
  barIndex: number;
  stepIndex: number;
  startTick: number;
  durationTicks: number;
  startMs: number;
  durationMs: number;
  humanizeOffsetMs: number;
  strumOffsetMs: number;
  isFill?: boolean;
  isGhost?: boolean;
  isPassing?: boolean;
  strumDirection?: StrumDirection;
}

export interface GeneratedSequence {
  events: ScheduledNoteEvent[];
  totalTicks: number;
  totalMs: number;
  ticksPerBar: number;
  stepsPerBar: 12 | 16;
  ppqn: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function isTrackAudible(
  track: TrackId,
  mixer?: Partial<Record<TrackId, TrackMixerState>>
): boolean {
  if (!mixer) return true;
  const anySolo =
    Boolean(mixer.drums?.solo) ||
    Boolean(mixer.bass?.solo) ||
    Boolean(mixer.keys?.solo);
  const state = mixer[track];
  if (anySolo) {
    return Boolean(state?.solo);
  }
  return !state?.muted;
}

interface FillSpec {
  step: number;
  role: DrumLane;
  midiNote: number;
  baseVelocity: number;
  skipIfBaseSnare?: boolean;
}

function getBar4FillSpecs(timeSig: TimeSignature): {
  suppressHatSteps: Set<number>;
  hits: FillSpec[];
} {
  if (timeSig === '6/8') {
    return {
      suppressHatSteps: new Set([9, 10, 11]),
      hits: [
        { step: 8, role: 'snare', midiNote: 38, baseVelocity: 78, skipIfBaseSnare: true },
        { step: 9, role: 'snare', midiNote: 38, baseVelocity: 64 },
        { step: 10, role: 'perc', midiNote: 47, baseVelocity: 86 }, // Mid Tom
        { step: 11, role: 'perc', midiNote: 45, baseVelocity: 94 }, // Low Tom
      ],
    };
  }
  return {
    suppressHatSteps: new Set([13, 14, 15]),
    hits: [
      { step: 13, role: 'snare', midiNote: 38, baseVelocity: 68 },
      { step: 14, role: 'perc', midiNote: 47, baseVelocity: 86 }, // Mid Tom
      { step: 15, role: 'perc', midiNote: 45, baseVelocity: 96 }, // Low Tom
    ],
  };
}

const MAJOR_SCALE_PCS = [0, 2, 4, 5, 7, 9, 11];

function buildScaleMidiNotes(key: MusicalKey, minMidi: number, maxMidi: number): number[] {
  const keyPc = ((KEY_TO_SEMITONE[key] ?? 0) % 12 + 12) % 12;
  const scalePcSet = new Set(MAJOR_SCALE_PCS.map((iv) => (keyPc + iv) % 12));
  const out: number[] = [];
  for (let m = minMidi; m <= maxMidi; m++) {
    if (scalePcSet.has(((m % 12) + 12) % 12)) out.push(m);
  }
  return out;
}

/**
 * Single source of truth used by BOTH live Web Audio playback and .MID export
 * to guarantee 100% Audio + MIDI parity.
 */
export function buildPatternSequence(config: SequenceConfig): GeneratedSequence {
  const ppqn = config.ppqn ?? PPQN;
  const effectiveBpm = getEffectiveBpm(config.bpm, config.halfTime);
  const scale = ppqn / 480;
  const ticksPerStep = Math.round(TICKS_PER_STEP * scale);
  const stepsPerBar = getStepsPerBar(config.timeSig);
  const ticksPerBar = getTicksPerBar(config.timeSig, ppqn);
  const totalTicks = ticksPerBar * config.bars;
  const seed = config.seed ?? 4201;
  const h = clamp(config.humanize, 0, 100) / 100;
  const grooveFeel: GrooveFeelId = config.grooveFeel ?? 'laid-back-68';
  const autoFill = config.autoFill !== false;
  const keysTension: KeysTensionLevel = config.keysTension ?? 'clean';
  const keysAutoFill = config.keysAutoFill === true;
  const mutedDrumLanes = config.mutedDrumLanes ?? {};
  const bassStyleProfile = config.bassStyle
    ? BASS_STYLE_PROFILES.find((p) => p.id === config.bassStyle)
    : undefined;
  const keysStyleProfile = config.keysStyle
    ? KEYS_STYLE_PROFILES.find((p) => p.id === config.keysStyle)
    : undefined;
  const effectiveBassSteps = bassStyleProfile
    ? config.timeSig === '6/8'
      ? bassStyleProfile.steps68
      : bassStyleProfile.steps44
    : config.bass;
  const effectiveSynthSteps = keysStyleProfile
    ? config.timeSig === '6/8'
      ? keysStyleProfile.steps68
      : keysStyleProfile.steps44
    : config.synth;

  const barParsedSlots: ParsedChord[][] = Array.from({ length: config.bars }, (_, bar) => {
    const chordEntry = config.chords[bar % Math.max(1, config.chords.length)] ?? 'Imaj7';
    const symbols = splitBarChords(chordEntry);
    const safeSymbols = symbols.length > 0 ? symbols : ['Imaj7'];
    return safeSymbols.map((sym) => parseRomanChord(sym, config.key));
  });

  const flatParsedChords: ParsedChord[] = [];
  const barSlotRanges: Array<{ start: number; count: number }> = [];
  for (const slots of barParsedSlots) {
    barSlotRanges.push({ start: flatParsedChords.length, count: slots.length });
    for (const c of slots) flatParsedChords.push(c);
  }

  const flatVoiceLed =
    config.smoothVoiceLeading === false
      ? flatParsedChords.map((c) => c.voicingMidi)
      : voiceLeadProgression(flatParsedChords);

  const barVoiceLedSlots: number[][][] = barSlotRanges.map(({ start, count }) =>
    flatVoiceLed.slice(start, start + count)
  );

  const halfStep = Math.floor(stepsPerBar / 2);
  const fillSpecs = getBar4FillSpecs(config.timeSig);
  const ghostCandidateSteps =
    config.timeSig === '6/8' ? [4, 5, 9, 11] : [3, 7, 9, 15];

  const events: ScheduledNoteEvent[] = [];
  let strumTriggerIdx = 0;

  for (let bar = 0; bar < config.bars; bar++) {
    const barSlots = barParsedSlots[bar];
    const isSplitBar = barSlots.length === 2;
    const barStartTick = bar * ticksPerBar;
    const halfBarTick = barStartTick + halfStep * ticksPerStep;
    const isPhraseStart = bar % 4 === 0;
    const isPhraseEnd = (bar + 1) % 4 === 0;
    const applyBar4Fill = h > 0 && autoFill && isPhraseEnd;
    const fillSnareSteps = new Set<number>();

    // DRUMS (MIDI Channel 10 -> index 9)
    if (isTrackAudible('drums', config.mixer)) {
      for (const lane of DRUM_LANES) {
        if (mutedDrumLanes[lane.id]) continue;
        const lanePattern = config.drums[lane.id];
        for (let step = 0; step < stepsPerBar; step++) {
          if (applyBar4Fill && lane.id === 'hihatClosed' && fillSpecs.suppressHatSteps.has(step)) {
            continue;
          }

          const baseVel = lanePattern[step] ?? 0;
          if (baseVel <= 0) continue;

          const phraseProgress =
            h > 0 ? ((bar % 4) * stepsPerBar + step) / (4 * stepsPerBar) : 0;
          const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, effectiveBpm);
          const swingTicks = msToTicks(swingMs, effectiveBpm, ppqn);

          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: effectiveBpm,
            ppqn,
            barIndex: bar,
            stepIndex: step,
            role: lane.id,
            baseVelocity: baseVel,
            seed,
            microTimingBiasMs: config.microTimingMs?.[lane.id],
            velocityProfile: config.velocityProfile,
            grooveFeel,
            phraseProgress,
          });

          const rawStartTick = barStartTick + step * ticksPerStep + swingTicks + hum.totalOffsetTicks;
          const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
          const durationTicks = Math.round((lane.id === 'hihatOpen' ? 180 : 90) * scale);

          events.push({
            track: 'drums',
            channel: 9,
            role: lane.id,
            midiNote: lane.midiNote,
            velocity: hum.velocity,
            barIndex: bar,
            stepIndex: step,
            startTick,
            durationTicks,
            startMs: ticksToMs(startTick, effectiveBpm, ppqn),
            durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: 0,
          });
        }
      }

      // Bar 1 / phrase start Crash accent
      if (
        !mutedDrumLanes.hihatOpen &&
        h > 0 &&
        autoFill &&
        isPhraseStart &&
        (config.drums.hihatOpen[0] ?? 0) <= 0
      ) {
        const crashBaseVel = Math.round(64 + 24 * h);
        const hum = humanizeNote({
          humanizePct: config.humanize,
          timeSig: config.timeSig,
          bpm: effectiveBpm,
          ppqn,
          barIndex: bar,
          stepIndex: 0,
          role: 'hihatOpen',
          baseVelocity: crashBaseVel,
          seed: seed + 71,
          velocityProfile: config.velocityProfile,
          grooveFeel,
          phraseProgress: 0,
        });
        const startTick = Math.max(0, Math.min(totalTicks - 10, barStartTick + hum.totalOffsetTicks));
        const durationTicks = Math.round(280 * scale);
        events.push({
          track: 'drums',
          channel: 9,
          role: 'hihatOpen',
          midiNote: 49, // Crash Cymbal 1
          velocity: hum.velocity,
          barIndex: bar,
          stepIndex: 0,
          startTick,
          durationTicks,
          startMs: ticksToMs(startTick, effectiveBpm, ppqn),
          durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
          humanizeOffsetMs: hum.offsetMs,
          strumOffsetMs: 0,
          isFill: true,
        });
      }

      // Bar 4 / phrase end Auto Fill
      if (applyBar4Fill) {
        for (const spec of fillSpecs.hits) {
          if (mutedDrumLanes[spec.role]) {
            continue;
          }
          if (spec.skipIfBaseSnare && (config.drums.snare[spec.step] ?? 0) > 0) {
            continue;
          }
          if (spec.role === 'snare') {
            fillSnareSteps.add(spec.step);
          }
          const phraseProgress = ((bar % 4) * stepsPerBar + spec.step) / (4 * stepsPerBar);
          const swingMs = getSwingOffsetMs(spec.step, config.timeSig, config.swing, effectiveBpm);
          const swingTicks = msToTicks(swingMs, effectiveBpm, ppqn);
          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: effectiveBpm,
            ppqn,
            barIndex: bar,
            stepIndex: spec.step,
            role: spec.role,
            baseVelocity: spec.baseVelocity,
            seed: seed + 313,
            microTimingBiasMs: config.microTimingMs?.[spec.role],
            velocityProfile: config.velocityProfile,
            grooveFeel,
            phraseProgress,
          });
          const rawStartTick =
            barStartTick + spec.step * ticksPerStep + swingTicks + hum.totalOffsetTicks;
          const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
          const durationTicks = Math.round(110 * scale);
          events.push({
            track: 'drums',
            channel: 9,
            role: spec.role,
            midiNote: spec.midiNote,
            velocity: hum.velocity,
            barIndex: bar,
            stepIndex: spec.step,
            startTick,
            durationTicks,
            startMs: ticksToMs(startTick, effectiveBpm, ppqn),
            durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: 0,
            isFill: true,
          });
        }
      }

      // Intentional subtle snare ghost notes (velocity 25–45) when humanize > 0
      if (!mutedDrumLanes.snare && h > 0) {
        const ghostThreshold = 0.3 + 0.45 * h;
        for (const step of ghostCandidateSteps) {
          if ((config.drums.snare[step] ?? 0) > 0 || fillSnareSteps.has(step)) {
            continue;
          }
          if (seededRandom(seed, bar, step, 909) >= ghostThreshold) {
            continue;
          }
          const baseGhostVel = Math.round(25 + seededRandom(seed, bar, step, 919) * 20);
          const phraseProgress = ((bar % 4) * stepsPerBar + step) / (4 * stepsPerBar);
          const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, effectiveBpm);
          const swingTicks = msToTicks(swingMs, effectiveBpm, ppqn);
          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: effectiveBpm,
            ppqn,
            barIndex: bar,
            stepIndex: step,
            role: 'snare',
            baseVelocity: baseGhostVel,
            seed: seed + 17,
            microTimingBiasMs: config.microTimingMs?.snare,
            velocityProfile: config.velocityProfile,
            grooveFeel,
            phraseProgress,
          });
          const rawStartTick = barStartTick + step * ticksPerStep + swingTicks + hum.totalOffsetTicks;
          const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
          const durationTicks = Math.round(80 * scale);
          const ghostVelocity = Math.round(clamp(baseGhostVel * (0.9 + 0.1 * h), 25, 45));

          events.push({
            track: 'drums',
            channel: 9,
            role: 'snare',
            midiNote: 38,
            velocity: ghostVelocity,
            barIndex: bar,
            stepIndex: step,
            startTick,
            durationTicks,
            startMs: ticksToMs(startTick, effectiveBpm, ppqn),
            durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: 0,
            isGhost: true,
          });
        }
      }
    }

    // BASS (MIDI Channel 1 -> index 0)
    if (isTrackAudible('bass', config.mixer)) {
      const hasBassMask =
        Array.isArray(config.bassRhythmMask) && config.bassRhythmMask.length === stepsPerBar;
      const kickVelocities = config.drums.kick ?? [];
      const activeKickSteps: number[] = [];
      for (let s = 0; s < stepsPerBar; s++) {
        if ((kickVelocities[s] ?? 0) > 0) activeKickSteps.push(s);
      }
      const fallbackKickSteps = activeKickSteps.length > 0 ? activeKickSteps : [0];
      const kickSet = new Set(fallbackKickSteps);

      // Build effective bass steps for this bar respecting kick-lock and rhythm mask
      const barBassSteps: (BassStep | null)[] = Array.from({ length: stepsPerBar }, (_, step) => {
        if (hasBassMask && (config.bassRhythmMask![step] ?? 0) <= 0) {
          return null;
        }
        const styleStep = effectiveBassSteps[step];
        if (config.bassLockToKick && !hasBassMask) {
          if (!kickSet.has(step)) return null;
          const kickVel = kickVelocities[step] ?? 96;
          const nextKick = fallbackKickSteps.find((ks) => ks > step);
          const gateSteps = nextKick !== undefined
            ? Math.max(1, Math.min(4, nextKick - step))
            : Math.max(1, Math.min(4, stepsPerBar - step));
          const degree =
            styleStep && styleStep.degree !== null
              ? styleStep.degree
              : step === 0
              ? 1
              : step === Math.floor(stepsPerBar / 2)
              ? 1
              : step % 3 === 0
              ? 5
              : 3;
          return {
            degree,
            octaveOffset: styleStep?.octaveOffset ?? 0,
            velocity: Math.round(clamp(kickVel * 0.96, 62, 118)),
            gateSteps,
          };
        }
        if (hasBassMask && (config.bassRhythmMask![step] ?? 0) > 0) {
          if (styleStep && styleStep.degree !== null && styleStep.velocity > 0) {
            return styleStep;
          }
          const synthDegree =
            step === 0 ? 1 : step === Math.floor(stepsPerBar / 2) ? 1 : step % 4 === 2 ? 8 : 5;
          return {
            degree: synthDegree,
            octaveOffset: 0,
            velocity: step === 0 ? 102 : 84,
            gateSteps: 2,
          };
        }
        return styleStep && styleStep.degree !== null && styleStep.velocity > 0
          ? styleStep
          : null;
      });

      // Guaranteed half-bar re-trigger on split bars unless explicitly muted by custom mask
      const bassHalfMuted = hasBassMask && (config.bassRhythmMask![halfStep] ?? 0) <= 0;
      if (isSplitBar && !bassHalfMuted) {
        const halfExisting = barBassSteps[halfStep];
        if (!halfExisting || halfExisting.degree === null || halfExisting.velocity <= 0) {
          const refStep =
            effectiveBassSteps[0] && effectiveBassSteps[0].degree !== null && effectiveBassSteps[0].velocity > 0
              ? effectiveBassSteps[0]
              : effectiveBassSteps.find((s) => s.degree !== null && s.velocity > 0);
          barBassSteps[halfStep] = {
            degree: 1,
            octaveOffset: 0,
            velocity: refStep?.velocity && refStep.velocity > 0 ? refStep.velocity : 96,
            gateSteps: Math.max(1, Math.min(refStep?.gateSteps ?? 2, stepsPerBar - halfStep)),
          };
        }
      }

      for (let step = 0; step < stepsPerBar; step++) {
        const bassStep = barBassSteps[step];
        if (!bassStep || bassStep.degree === null || bassStep.velocity <= 0) continue;

        const isFirstHalfSplit = isSplitBar && step < halfStep;
        const slotChord = barSlots[isSplitBar && step >= halfStep ? 1 : 0];
        const midiNote = resolveBassMidi(bassStep, slotChord);
        if (midiNote === null) continue;

        const phraseProgress = h > 0 ? ((bar % 4) * stepsPerBar + step) / (4 * stepsPerBar) : 0;
        const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, effectiveBpm);
        const swingTicks = msToTicks(swingMs, effectiveBpm, ppqn);

        const hum = humanizeNote({
          humanizePct: config.humanize,
          timeSig: config.timeSig,
          bpm: effectiveBpm,
          ppqn,
          barIndex: bar,
          stepIndex: step,
          role: 'bass',
          baseVelocity: bassStep.velocity,
          seed,
          microTimingBiasMs: config.microTimingMs?.bass,
          velocityProfile: config.velocityProfile,
          grooveFeel,
          phraseProgress,
        });

        const rawStartTick = barStartTick + step * ticksPerStep + swingTicks + hum.totalOffsetTicks;
        const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
        const gate = Math.max(1, bassStep.gateSteps ?? 2);
        let durationTicks = Math.max(40, Math.min(totalTicks - startTick, gate * ticksPerStep - 12));
        if (isFirstHalfSplit) {
          const releaseGapTicks = h > 0 ? msToTicks(30 + 30 * h, effectiveBpm, ppqn) : 12;
          durationTicks = Math.max(20, Math.min(durationTicks, halfBarTick - releaseGapTicks - startTick));
        }

        events.push({
          track: 'bass',
          channel: 0,
          role: 'bass',
          midiNote,
          velocity: hum.velocity,
          barIndex: bar,
          stepIndex: step,
          startTick,
          durationTicks,
          startMs: ticksToMs(startTick, effectiveBpm, ppqn),
          durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
          humanizeOffsetMs: hum.offsetMs,
          strumOffsetMs: 0,
        });
      }

      // Bass Articulation: low-velocity passing / approach note on last step before chord change
      if (config.humanize >= 35) {
        const lastStep = stepsPerBar - 1;
        const lastSlotChord = barSlots[isSplitBar ? 1 : 0];
        const nextBarFirstChord = barParsedSlots[(bar + 1) % config.bars][0];
        const maskedOutLastStep =
          hasBassMask && (config.bassRhythmMask![lastStep] ?? 0) <= 0;
        const lastStepOccupied =
          Boolean(barBassSteps[lastStep]) &&
          barBassSteps[lastStep]!.degree !== null &&
          barBassSteps[lastStep]!.velocity > 0;

        if (!maskedOutLastStep && !lastStepOccupied && nextBarFirstChord.bassMidi !== lastSlotChord.bassMidi) {
          const approachMidi = Math.round(
            clamp(
              nextBarFirstChord.bassMidi > lastSlotChord.bassMidi
                ? nextBarFirstChord.bassMidi - 1
                : nextBarFirstChord.bassMidi + 1,
              28,
              64
            )
          );
          const phraseProgress = ((bar % 4) * stepsPerBar + lastStep) / (4 * stepsPerBar);
          const swingMs = getSwingOffsetMs(lastStep, config.timeSig, config.swing, effectiveBpm);
          const swingTicks = msToTicks(swingMs, effectiveBpm, ppqn);
          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: effectiveBpm,
            ppqn,
            barIndex: bar,
            stepIndex: lastStep,
            role: 'bass',
            baseVelocity: 48,
            seed: seed + 503,
            microTimingBiasMs: config.microTimingMs?.bass,
            velocityProfile: config.velocityProfile,
            grooveFeel,
            phraseProgress,
          });
          const rawStartTick =
            barStartTick + lastStep * ticksPerStep + swingTicks + hum.totalOffsetTicks;
          const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
          const durationTicks = Math.max(
            40,
            Math.min(totalTicks - startTick, Math.round(ticksPerStep * 0.8))
          );
          const passingVelocity = Math.round(clamp(hum.velocity, 36, 58));

          events.push({
            track: 'bass',
            channel: 0,
            role: 'bass',
            midiNote: approachMidi,
            velocity: passingVelocity,
            barIndex: bar,
            stepIndex: lastStep,
            startTick,
            durationTicks,
            startMs: ticksToMs(startTick, effectiveBpm, ppqn),
            durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: 0,
            isPassing: true,
          });
        }
      }
    }

    // KEYS / GUITAR (MIDI Channel 2 -> index 1)
    if (isTrackAudible('keys', config.mixer)) {
      const hasKeysMask =
        Array.isArray(config.keysRhythmMask) && config.keysRhythmMask.length === stepsPerBar;
      const isTwoHandStyle =
        config.keysStyle === 'ballad-2hand' ||
        config.keysStyle === 'indie-ep-comp' ||
        config.keysStyle === 'dream-sparkle' ||
        config.keysStyle === 'acoustic-strum' ||
        config.keysStyle === 'chorus-lush' ||
        config.keysStyle === 'ballad-accomp';

      const barSynthSteps: (SynthStep | null)[] = Array.from({ length: stepsPerBar }, (_, step) => {
        if (hasKeysMask && (config.keysRhythmMask![step] ?? 0) <= 0) {
          return null;
        }
        const styleStep = effectiveSynthSteps[step];
        if (hasKeysMask && (config.keysRhythmMask![step] ?? 0) > 0) {
          if (styleStep && styleStep.trigger && styleStep.velocity > 0) {
            return styleStep;
          }
          return {
            trigger: true,
            velocity: step === 0 ? 90 : 74,
            gateSteps: 3,
            voiceMode: effectiveSynthSteps.find((s) => s.trigger)?.voiceMode ?? 'chord',
            hand: isTwoHandStyle ? (step === 0 ? 'both' : 'right') : undefined,
          };
        }
        return styleStep && styleStep.trigger && styleStep.velocity > 0 ? styleStep : null;
      });

      // Guaranteed half-bar re-trigger on split bars unless explicitly muted by custom mask
      const keysHalfMuted = hasKeysMask && (config.keysRhythmMask![halfStep] ?? 0) <= 0;
      if (isSplitBar && !keysHalfMuted) {
        const halfExisting = barSynthSteps[halfStep];
        if (!halfExisting || !halfExisting.trigger || halfExisting.velocity <= 0) {
          const refStep = effectiveSynthSteps[0]?.trigger && effectiveSynthSteps[0].velocity > 0
            ? effectiveSynthSteps[0]
            : effectiveSynthSteps.find((s) => s.trigger && s.velocity > 0);
          barSynthSteps[halfStep] = {
            trigger: true,
            velocity: refStep?.velocity && refStep.velocity > 0 ? refStep.velocity : 86,
            gateSteps: Math.max(
              1,
              Math.min(refStep?.gateSteps ?? (stepsPerBar - halfStep), stepsPerBar - halfStep)
            ),
            voiceMode: refStep?.voiceMode ?? 'chord',
            ...(refStep?.hand ? { hand: refStep.hand } : isTwoHandStyle ? { hand: 'both' } : {}),
          };
        }
      }

      const triggeredSteps: number[] = [];
      for (let s = 0; s < stepsPerBar; s++) {
        if (barSynthSteps[s]) triggeredSteps.push(s);
      }

      const arpWaveOrder = [0, 2, 1, 3, 2, 1];
      let arpCounter = 0;

      for (let step = 0; step < stepsPerBar; step++) {
        const synthStep = barSynthSteps[step];
        if (!synthStep || !synthStep.trigger || synthStep.velocity <= 0) continue;

        const slotIdx = isSplitBar && step >= halfStep ? 1 : 0;
        const isFirstHalfSplit = isSplitBar && step < halfStep;
        const slotChord = barSlots[slotIdx];
        const baseChordNotes = barVoiceLedSlots[bar][slotIdx];
        const fullChordNotes = applyKeysTensionToMidiNotes(
          baseChordNotes,
          slotChord,
          keysTension
        );
        const lowestUpper = fullChordNotes[0] ?? 60;
        let lhRoot = Math.max(36, Math.min(59, lowestUpper - 12));
        if (slotChord.bassSemitone !== undefined) {
          const bassPc = ((slotChord.bassSemitone % 12) + 12) % 12;
          let slashLh = 36 + bassPc;
          while (slashLh < 40) slashLh += 12;
          if (slashLh >= lowestUpper) slashLh -= 12;
          lhRoot = Math.max(36, Math.min(59, slashLh));
        }
        const lhFifth = Math.max(36, Math.min(64, lhRoot + 7));
        const rhNotes =
          config.keysStyle === 'dream-sparkle'
            ? fullChordNotes.map((n) => Math.min(88, n + 12))
            : fullChordNotes;

        const strumDirection: StrumDirection =
          h > 0 && strumTriggerIdx % 2 === 1 ? 'up' : 'down';
        strumTriggerIdx++;

        const phraseProgress = h > 0 ? ((bar % 4) * stepsPerBar + step) / (4 * stepsPerBar) : 0;
        const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, effectiveBpm);
        const swingTicks = msToTicks(swingMs, effectiveBpm, ppqn);
        const gate = Math.max(1, synthStep.gateSteps ?? 4);

        const hand = synthStep.hand;
        let noteEntries: { midiNote: number; velScale: number }[] = [];

        if (hand === 'left') {
          noteEntries = [
            { midiNote: lhRoot, velScale: 1.0 },
            { midiNote: lhFifth, velScale: 0.84 },
          ];
        } else if (hand === 'open') {
          noteEntries = [
            { midiNote: lhRoot, velScale: 1.02 },
            { midiNote: lhFifth, velScale: 0.88 },
            ...rhNotes.map((n, i) => ({
              midiNote: n,
              velScale: 0.92 + (i === rhNotes.length - 1 ? 0.08 : 0),
            })),
          ];
        } else if (hand === 'both') {
          noteEntries = [
            { midiNote: lhRoot, velScale: 0.98 },
            ...rhNotes.map((n) => ({ midiNote: n, velScale: 0.88 })),
          ];
        } else if (synthStep.voiceMode === 'arp' && rhNotes.length > 0) {
          const waveIdx = arpWaveOrder[arpCounter++ % arpWaveOrder.length] % rhNotes.length;
          noteEntries = [{ midiNote: rhNotes[waveIdx], velScale: 0.94 }];
        } else if (hand === 'right') {
          noteEntries = rhNotes.map((n, i) => ({
            midiNote: n,
            velScale: 0.82 + (i === rhNotes.length - 1 ? 0.1 : 0),
          }));
        } else {
          noteEntries = fullChordNotes.map((n) => ({ midiNote: n, velScale: 1.0 }));
        }

        // Determine next chord/trigger boundary for natural release gap (30–60 ms)
        const nextTriggerStep = triggeredSteps.find((s) => s > step);
        const nextChangeTick =
          nextTriggerStep !== undefined
            ? barStartTick + nextTriggerStep * ticksPerStep
            : (bar + 1) * ticksPerBar;
        const releaseGapMs = 30 + 30 * h;
        const releaseGapTicks =
          h > 0 ? msToTicks(releaseGapMs, effectiveBpm, ppqn) : isFirstHalfSplit ? 12 : 0;

        noteEntries.forEach(({ midiNote, velScale }, idx) => {
          const scaledBaseVel = Math.round(clamp(synthStep.velocity * velScale, 28, 127));
          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: effectiveBpm,
            ppqn,
            barIndex: bar,
            stepIndex: step,
            role: 'keys',
            baseVelocity: scaledBaseVel,
            chordToneIndex: idx,
            chordSize: noteEntries.length,
            keysPatch: config.keysPatch,
            seed,
            microTimingBiasMs: config.microTimingMs?.keys,
            velocityProfile: config.velocityProfile,
            grooveFeel,
            strumDirection,
            phraseProgress,
          });

          const isBalladRoll =
            config.keysStyle === 'ballad-accomp' &&
            h > 0 &&
            (hand === 'right' || hand === 'both' || hand === 'open') &&
            noteEntries.length > 1;
          const microRollMs = isBalladRoll
            ? ((idx / (noteEntries.length - 1)) * (12 + 12 * h))
            : 0;
          const microRollTicks = microRollMs > 0 ? msToTicks(microRollMs, effectiveBpm, ppqn) : 0;

          const rawStartTick =
            barStartTick + step * ticksPerStep + swingTicks + hum.totalOffsetTicks + microRollTicks;
          const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
          let durationTicks = Math.max(
            40,
            Math.min(totalTicks - startTick, gate * ticksPerStep - 16)
          );
          if (h > 0 || isFirstHalfSplit) {
            const capTarget = isFirstHalfSplit
              ? Math.min(nextChangeTick, halfBarTick)
              : nextChangeTick;
            const capped = capTarget - releaseGapTicks - startTick;
            durationTicks = Math.max(20, Math.min(durationTicks, capped));
          }

          events.push({
            track: 'keys',
            channel: 1,
            role: 'keys',
            midiNote,
            velocity: hum.velocity,
            barIndex: bar,
            stepIndex: step,
            startTick,
            durationTicks,
            startMs: ticksToMs(startTick, effectiveBpm, ppqn),
            durationMs: ticksToMs(durationTicks, effectiveBpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: hum.strumOffsetMs + microRollMs,
            strumDirection,
          });
        });
      }

      // Auto Piano Fill: deterministic 2-to-4 note right-hand melodic transition into next bar chord
      if (keysAutoFill) {
        const lastSlotChord = barSlots[isSplitBar ? 1 : 0];
        const nextBarIdx = (bar + 1) % config.bars;
        const nextBarFirstChord = barParsedSlots[nextBarIdx][0];
        const nextBarChordNotes = barVoiceLedSlots[nextBarIdx][0];
        if (nextBarFirstChord.symbol !== lastSlotChord.symbol) {
          const nextBarStartTick = (bar + 1) * ticksPerBar;
          const fillSteps =
            config.timeSig === '6/8'
              ? isSplitBar
                ? [10, 11]
                : [9, 10, 11]
              : isSplitBar
              ? [14, 15]
              : [13, 14, 15];
          const scaleNotes = buildScaleMidiNotes(config.key, 60, 84);
          if (scaleNotes.length > 0) {
            const rawTarget =
              nextBarChordNotes.length >= 2
                ? nextBarChordNotes[Math.min(1 + (bar % 2), nextBarChordNotes.length - 1)]
                : (nextBarChordNotes[0] ?? 67);
            const clampedTarget = clamp(rawTarget, 62, 81);
            let targetIdx = 0;
            let bestDist = Infinity;
            for (let si = 0; si < scaleNotes.length; si++) {
              const d = Math.abs(scaleNotes[si] - clampedTarget);
              if (d < bestDist) {
                bestDist = d;
                targetIdx = si;
              }
            }
            const ascending = bar % 2 === 0;
            fillSteps.forEach((fillStep, fIdx) => {
              const stepsFromTarget = fillSteps.length - fIdx;
              const noteIdx = clamp(
                ascending ? targetIdx - stepsFromTarget : targetIdx + stepsFromTarget,
                0,
                scaleNotes.length - 1
              );
              const midiNote = scaleNotes[noteIdx];
              const velocity = Math.round(clamp(58 + fIdx * 9 + (bar % 3) * 1, 58, 78));
              const rawStartTick = barStartTick + fillStep * ticksPerStep;
              const startTick = Math.max(0, Math.min(nextBarStartTick - 35, rawStartTick));
              const maxAllowedDuration = nextBarStartTick - 15 - startTick;
              if (maxAllowedDuration <= 0) return;
              const desiredDuration = Math.round(ticksPerStep * 0.85);
              const durationTicks = Math.max(20, Math.min(desiredDuration, maxAllowedDuration));
              const safeDuration = Math.min(durationTicks, nextBarStartTick - 15 - startTick);
              if (safeDuration <= 0) return;

              events.push({
                track: 'keys',
                channel: 1,
                role: 'keys',
                midiNote,
                velocity,
                barIndex: bar,
                stepIndex: fillStep,
                startTick,
                durationTicks: safeDuration,
                startMs: ticksToMs(startTick, effectiveBpm, ppqn),
                durationMs: ticksToMs(safeDuration, effectiveBpm, ppqn),
                humanizeOffsetMs: 0,
                strumOffsetMs: 0,
                isFill: true,
              });
            });
          }
        }
      }
    }
  }

  events.sort((a, b) => a.startTick - b.startTick || a.channel - b.channel || a.midiNote - b.midiNote);

  return {
    events,
    totalTicks,
    totalMs: ticksToMs(totalTicks, effectiveBpm, ppqn),
    ticksPerBar,
    stepsPerBar,
    ppqn,
  };
}

export type SongBaseConfig = Omit<
  SequenceConfig,
  'bars' | 'chords' | 'drums' | 'autoFill'
>;

/**
 * Stitches multiple SongSections sequentially into a single continuous
 * GeneratedSequence with cumulative tick, ms, and barIndex offsets.
 */
export function buildSongSequence(
  sections: SongSection[],
  baseConfig: SongBaseConfig
): GeneratedSequence {
  const ppqn = baseConfig.ppqn ?? PPQN;
  const effectiveBpm = getEffectiveBpm(baseConfig.bpm, baseConfig.halfTime);
  const stepsPerBar = getStepsPerBar(baseConfig.timeSig);
  const ticksPerBar = getTicksPerBar(baseConfig.timeSig, ppqn);

  const allEvents: ScheduledNoteEvent[] = [];
  let cumulativeTicks = 0;
  let cumulativeBars = 0;

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];

    // Merge global mixer with per-section mutedTracks
    let mergedMixer = baseConfig.mixer;
    if (section.mutedTracks) {
      const nextMixer: Partial<Record<TrackId, TrackMixerState>> = {
        ...(baseConfig.mixer ?? {}),
      };
      for (const trackId of ['drums', 'bass', 'keys'] as TrackId[]) {
        if (section.mutedTracks[trackId]) {
          const existing = nextMixer[trackId];
          nextMixer[trackId] = {
            volume: existing?.volume ?? 85,
            muted: true,
            solo: false,
          };
        }
      }
      mergedMixer = nextMixer;
    }

    // Merge global mutedDrumLanes with per-section mutedDrumLanes
    let mergedMutedDrumLanes = baseConfig.mutedDrumLanes;
    if (section.mutedDrumLanes) {
      const nextLanes: Partial<Record<DrumLane, boolean>> = {
        ...(baseConfig.mutedDrumLanes ?? {}),
      };
      for (const lane of DRUM_LANES) {
        if (section.mutedDrumLanes[lane.id]) {
          nextLanes[lane.id] = true;
        }
      }
      mergedMutedDrumLanes = nextLanes;
    }

    const sectionSeq = buildPatternSequence({
      ...baseConfig,
      ppqn,
      bars: section.bars,
      chords: section.chords,
      drums: section.drumPattern,
      autoFill: section.autoFill,
      mixer: mergedMixer,
      mutedDrumLanes: mergedMutedDrumLanes,
      bassStyle: section.bassStyle ?? baseConfig.bassStyle,
      keysStyle: section.keysStyle ?? baseConfig.keysStyle,
      seed: (baseConfig.seed ?? 4201) + i * 101,
    });

    for (const ev of sectionSeq.events) {
      const startTick = ev.startTick + cumulativeTicks;
      allEvents.push({
        ...ev,
        barIndex: ev.barIndex + cumulativeBars,
        startTick,
        startMs: ticksToMs(startTick, effectiveBpm, ppqn),
      });
    }

    cumulativeTicks += sectionSeq.totalTicks;
    cumulativeBars += section.bars;
  }

  allEvents.sort(
    (a, b) => a.startTick - b.startTick || a.channel - b.channel || a.midiNote - b.midiNote
  );

  return {
    events: allEvents,
    totalTicks: cumulativeTicks,
    totalMs: ticksToMs(cumulativeTicks, effectiveBpm, ppqn),
    ticksPerBar,
    stepsPerBar,
    ppqn,
  };
}
