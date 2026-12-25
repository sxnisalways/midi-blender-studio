import {
  getSwingOffsetMs,
  humanizeNote,
  msToTicks,
  ticksToMs,
} from '../audio/humanizer';
import {
  BassPatchId,
  BassStep,
  DRUM_LANES,
  DrumLane,
  DrumPattern,
  getStepsPerBar,
  getTicksPerBar,
  KeysPatchId,
  MicroTimingProfile,
  MusicalKey,
  parseRomanChord,
  PPQN,
  resolveBassMidi,
  SynthStep,
  TICKS_PER_STEP,
  TimeSignature,
  VelocityProfile,
} from '../data/styleDna';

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
  seed?: number;
  ppqn?: number;
  microTimingMs?: MicroTimingProfile;
  velocityProfile?: VelocityProfile;
  mixer?: Partial<Record<TrackId, TrackMixerState>>;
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
}

export interface GeneratedSequence {
  events: ScheduledNoteEvent[];
  totalTicks: number;
  totalMs: number;
  ticksPerBar: number;
  stepsPerBar: 12 | 16;
  ppqn: number;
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

/**
 * Single source of truth used by BOTH live Web Audio playback and .MID export
 * to guarantee 100% Audio + MIDI parity.
 */
export function buildPatternSequence(config: SequenceConfig): GeneratedSequence {
  const ppqn = config.ppqn ?? PPQN;
  const scale = ppqn / 480;
  const ticksPerStep = Math.round(TICKS_PER_STEP * scale);
  const stepsPerBar = getStepsPerBar(config.timeSig);
  const ticksPerBar = getTicksPerBar(config.timeSig, ppqn);
  const totalTicks = ticksPerBar * config.bars;
  const seed = config.seed ?? 4201;

  const events: ScheduledNoteEvent[] = [];

  for (let bar = 0; bar < config.bars; bar++) {
    const chordSymbol = config.chords[bar % config.chords.length] ?? 'Imaj7';
    const chord = parseRomanChord(chordSymbol, config.key);
    const barStartTick = bar * ticksPerBar;

    // DRUMS (MIDI Channel 10 -> index 9)
    if (isTrackAudible('drums', config.mixer)) {
      for (const lane of DRUM_LANES) {
        const lanePattern = config.drums[lane.id];
        for (let step = 0; step < stepsPerBar; step++) {
          const baseVel = lanePattern[step] ?? 0;
          if (baseVel <= 0) continue;

          const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, config.bpm);
          const swingTicks = msToTicks(swingMs, config.bpm, ppqn);

          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: config.bpm,
            ppqn,
            barIndex: bar,
            stepIndex: step,
            role: lane.id,
            baseVelocity: baseVel,
            seed,
            microTimingBiasMs: config.microTimingMs?.[lane.id],
            velocityProfile: config.velocityProfile,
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
            startMs: ticksToMs(startTick, config.bpm, ppqn),
            durationMs: ticksToMs(durationTicks, config.bpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: 0,
          });
        }
      }
    }

    // BASS (MIDI Channel 1 -> index 0)
    if (isTrackAudible('bass', config.mixer)) {
      for (let step = 0; step < stepsPerBar; step++) {
        const bassStep = config.bass[step];
        if (!bassStep || bassStep.degree === null || bassStep.velocity <= 0) continue;

        const midiNote = resolveBassMidi(bassStep, chord);
        if (midiNote === null) continue;

        const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, config.bpm);
        const swingTicks = msToTicks(swingMs, config.bpm, ppqn);

        const hum = humanizeNote({
          humanizePct: config.humanize,
          timeSig: config.timeSig,
          bpm: config.bpm,
          ppqn,
          barIndex: bar,
          stepIndex: step,
          role: 'bass',
          baseVelocity: bassStep.velocity,
          seed,
          microTimingBiasMs: config.microTimingMs?.bass,
          velocityProfile: config.velocityProfile,
        });

        const rawStartTick = barStartTick + step * ticksPerStep + swingTicks + hum.totalOffsetTicks;
        const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
        const gate = Math.max(1, bassStep.gateSteps ?? 2);
        const durationTicks = Math.max(40, Math.min(totalTicks - startTick, gate * ticksPerStep - 12));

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
          startMs: ticksToMs(startTick, config.bpm, ppqn),
          durationMs: ticksToMs(durationTicks, config.bpm, ppqn),
          humanizeOffsetMs: hum.offsetMs,
          strumOffsetMs: 0,
        });
      }
    }

    // KEYS / GUITAR (MIDI Channel 2 -> index 1)
    if (isTrackAudible('keys', config.mixer)) {
      for (let step = 0; step < stepsPerBar; step++) {
        const synthStep = config.synth[step];
        if (!synthStep || !synthStep.trigger || synthStep.velocity <= 0) continue;

        const swingMs = getSwingOffsetMs(step, config.timeSig, config.swing, config.bpm);
        const swingTicks = msToTicks(swingMs, config.bpm, ppqn);
        const gate = Math.max(1, synthStep.gateSteps ?? 4);
        const chordNotes = chord.voicingMidi;

        chordNotes.forEach((midiNote, idx) => {
          const hum = humanizeNote({
            humanizePct: config.humanize,
            timeSig: config.timeSig,
            bpm: config.bpm,
            ppqn,
            barIndex: bar,
            stepIndex: step,
            role: 'keys',
            baseVelocity: synthStep.velocity,
            chordToneIndex: idx,
            chordSize: chordNotes.length,
            keysPatch: config.keysPatch,
            seed,
            microTimingBiasMs: config.microTimingMs?.keys,
            velocityProfile: config.velocityProfile,
          });

          const rawStartTick = barStartTick + step * ticksPerStep + swingTicks + hum.totalOffsetTicks;
          const startTick = Math.max(0, Math.min(totalTicks - 10, rawStartTick));
          const durationTicks = Math.max(
            40,
            Math.min(totalTicks - startTick, gate * ticksPerStep - 16)
          );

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
            startMs: ticksToMs(startTick, config.bpm, ppqn),
            durationMs: ticksToMs(durationTicks, config.bpm, ppqn),
            humanizeOffsetMs: hum.offsetMs,
            strumOffsetMs: hum.strumOffsetMs,
          });
        });
      }
    }
  }

  events.sort((a, b) => a.startTick - b.startTick || a.channel - b.channel || a.midiNote - b.midiNote);

  return {
    events,
    totalTicks,
    totalMs: ticksToMs(totalTicks, config.bpm, ppqn),
    ticksPerBar,
    stepsPerBar,
    ppqn,
  };
}
