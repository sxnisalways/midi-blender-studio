import {
  DrumLane,
  KeysPatchId,
  PPQN,
  TimeSignature,
  VelocityProfile,
} from '../data/styleDna';

export type HumanizeRole = DrumLane | 'bass' | 'keys';

export interface HumanizeNoteParams {
  humanizePct: number;
  timeSig: TimeSignature;
  bpm: number;
  ppqn?: number;
  barIndex: number;
  stepIndex: number;
  role: HumanizeRole;
  baseVelocity: number;
  chordToneIndex?: number;
  chordSize?: number;
  keysPatch?: KeysPatchId;
  seed?: number;
  microTimingBiasMs?: number;
  velocityProfile?: VelocityProfile;
}

export interface HumanizedNoteResult {
  offsetMs: number;
  offsetTicks: number;
  strumOffsetMs: number;
  strumOffsetTicks: number;
  totalOffsetMs: number;
  totalOffsetTicks: number;
  velocity: number;
}

const MAX_TIMING_JITTER_MS = 14;
const MIN_STRUM_MS = 12;
const MAX_STRUM_MS = 28;

const ROLE_SALT: Record<HumanizeRole, number> = {
  kick: 101,
  snare: 202,
  hihatClosed: 303,
  hihatOpen: 404,
  perc: 505,
  bass: 606,
  keys: 707,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clampMidi(value: number): number {
  return Math.round(clamp(value, 1, 127));
}

/**
 * Deterministic seeded PRNG returning a float in [0, 1).
 */
export function seededRandom(
  seed: number,
  barIndex: number,
  stepIndex: number,
  salt: number
): number {
  let h = (Math.imul(seed | 0, 374761393) +
    Math.imul(barIndex + 1, 668265263) +
    Math.imul(stepIndex + 1, 2147483647) +
    Math.imul(salt + 1, 1274126177)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function msToTicks(ms: number, bpm: number, ppqn = PPQN): number {
  return Math.round((ms * ppqn * bpm) / 60000);
}

export function ticksToMs(ticks: number, bpm: number, ppqn = PPQN): number {
  return (ticks * 60000) / (ppqn * bpm);
}

export function isStrummedPatch(patch?: KeysPatchId): boolean {
  return patch === 'clean-guitar' || patch === 'jazz-guitar' || patch === 'rhodes-ep';
}

export function isDownbeatStep(stepIndex: number, timeSig: TimeSignature): boolean {
  if (timeSig === '6/8') {
    return stepIndex === 0 || stepIndex === 6;
  }
  return stepIndex === 0 || stepIndex === 8;
}

export function getSwingOffsetMs(
  stepIndex: number,
  timeSig: TimeSignature,
  swingPct: number,
  bpm: number
): number {
  const s = clamp(swingPct, 0, 100) / 100;
  if (s <= 0) return 0;
  // Apply swing delay to odd (offbeat) sixteenth subdivisions
  const isOddSubdivision = timeSig === '6/8' ? stepIndex % 2 === 1 : stepIndex % 2 === 1;
  if (!isOddSubdivision) return 0;
  // Maximum swing pushes offbeat by up to 33% of a sixteenth note
  const sixteenthMs = 60000 / bpm / 4;
  return Math.round(sixteenthMs * 0.33 * s * 100) / 100;
}

export function humanizeNote(params: HumanizeNoteParams): HumanizedNoteResult {
  const ppqn = params.ppqn ?? PPQN;
  const h = clamp(params.humanizePct, 0, 100) / 100;
  const baseVel = clampMidi(params.baseVelocity);

  if (h <= 0) {
    return {
      offsetMs: 0,
      offsetTicks: 0,
      strumOffsetMs: 0,
      strumOffsetTicks: 0,
      totalOffsetMs: 0,
      totalOffsetTicks: 0,
      velocity: baseVel,
    };
  }

  const seed = params.seed ?? 4201;
  const saltBase = ROLE_SALT[params.role] + (params.chordToneIndex ?? 0) * 17;

  const rTime = seededRandom(seed, params.barIndex, params.stepIndex, saltBase);
  const rPocket = seededRandom(seed, params.barIndex, params.stepIndex, saltBase + 13);
  const rVel = seededRandom(seed, params.barIndex, params.stepIndex, saltBase + 29);

  // Micro-timing offset bounded within ±14 ms scaled by Humanize %
  const maxScaled = MAX_TIMING_JITTER_MS * h;
  const biasMs = (params.microTimingBiasMs ?? 0) * h;
  let offsetMs = (rTime * 2 - 1) * maxScaled + biasMs;

  if (params.role === 'snare') {
    // Subtle laid-back snare pocket (+3 to +7 ms scaled by h)
    const pocketMs = (3 + rPocket * 4) * h;
    const micro = (rTime * 2 - 1) * 2.5 * h;
    offsetMs = clamp(pocketMs + micro + biasMs * 0.25, 0.5 * h, maxScaled);
  } else if (params.role === 'hihatClosed' || params.role === 'hihatOpen') {
    // Subtle push/pull feel on hi-hats
    const pushPull = (rPocket * 2 - 1) * 5.5 * h;
    offsetMs = clamp(pushPull + biasMs * 0.5, -maxScaled, maxScaled);
  } else {
    offsetMs = clamp(offsetMs, -maxScaled, maxScaled);
  }

  // Chord strum spread (12–28 ms total spread when active)
  let strumOffsetMs = 0;
  const chordSize = params.chordSize ?? 1;
  const chordIdx = params.chordToneIndex ?? 0;
  if (params.role === 'keys' && isStrummedPatch(params.keysPatch) && chordSize > 1) {
    const totalSpreadMs = MIN_STRUM_MS + (MAX_STRUM_MS - MIN_STRUM_MS) * h;
    strumOffsetMs = (chordIdx / (chordSize - 1)) * totalSpreadMs;
  }

  offsetMs = Math.round(offsetMs * 100) / 100;
  strumOffsetMs = Math.round(strumOffsetMs * 100) / 100;
  const totalOffsetMs = Math.round((offsetMs + strumOffsetMs) * 100) / 100;

  const offsetTicks = msToTicks(offsetMs, params.bpm, ppqn);
  const strumOffsetTicks = msToTicks(strumOffsetMs, params.bpm, ppqn);
  const totalOffsetTicks = offsetTicks + strumOffsetTicks;

  // Dynamic velocity curve
  const accentBoost = params.velocityProfile?.accentBoost ?? 10;
  const ghostScale = params.velocityProfile?.ghostScale ?? 0.88;
  const bassVariation = params.velocityProfile?.bassVariation ?? 9;

  let velocity = baseVel;

  if (isDownbeatStep(params.stepIndex, params.timeSig)) {
    velocity += accentBoost * h * (0.6 + rVel * 0.4);
  } else if (baseVel < 70) {
    // Softer ghost notes
    const target = baseVel * ghostScale;
    velocity = baseVel + (target - baseVel) * h - rVel * 4 * h;
  } else {
    velocity += (rVel * 2 - 1) * 7 * h;
  }

  if (params.role === 'bass') {
    velocity += (rPocket * 2 - 1) * bassVariation * h;
  }

  if (params.role === 'keys' && chordSize > 1) {
    // Slight organic voicing roll-off on top chord tones
    velocity += (rPocket * 2 - 1) * 5 * h - chordIdx * 1.2 * h;
  }

  return {
    offsetMs,
    offsetTicks,
    strumOffsetMs,
    strumOffsetTicks,
    totalOffsetMs,
    totalOffsetTicks,
    velocity: clampMidi(velocity),
  };
}
