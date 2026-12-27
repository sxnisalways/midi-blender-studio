import {
  DrumLane,
  KeysPatchId,
  ParsedChord,
  PPQN,
  TimeSignature,
  VelocityProfile,
} from '../data/styleDna';

export type HumanizeRole = DrumLane | 'bass' | 'keys';

export type GrooveFeelId = 'tight' | 'laid-back-68' | 'neo-soul';

export type StrumDirection = 'down' | 'up';

export interface GrooveFeelProfile {
  id: GrooveFeelId;
  label: string;
  shortLabel: string;
  description: string;
  maxJitterMs: number;
  snarePocketMinMs: number;
  snarePocketMaxMs: number;
  snareMicroJitterMs: number;
  hihatPushPullMs: number;
  hihatOffbeatPushMs: number;
  bassLockFactor: number;
}

export const GROOVE_FEEL_PROFILES: Record<GrooveFeelId, GrooveFeelProfile> = {
  tight: {
    id: 'tight',
    label: 'Tight Studio',
    shortLabel: 'Tight',
    description: '±6 ms jitter, punchy locked bass/kick, crisp downbeats',
    maxJitterMs: 6,
    snarePocketMinMs: 0.5,
    snarePocketMaxMs: 2.0,
    snareMicroJitterMs: 1.5,
    hihatPushPullMs: 2.5,
    hihatOffbeatPushMs: 0,
    bassLockFactor: 0.45,
  },
  'laid-back-68': {
    id: 'laid-back-68',
    label: 'Laid-Back Indie',
    shortLabel: 'Laid-Back',
    description: '±14 ms jitter, laid-back snare pocket (+4–9 ms), breathing hats',
    maxJitterMs: 14,
    snarePocketMinMs: 4,
    snarePocketMaxMs: 9,
    snareMicroJitterMs: 2.5,
    hihatPushPullMs: 5.5,
    hihatOffbeatPushMs: 0,
    bassLockFactor: 0.85,
  },
  'neo-soul': {
    id: 'neo-soul',
    label: 'Drunk / Neo-Soul',
    shortLabel: 'Neo-Soul',
    description: '±22 ms jitter, heavy snare drag (+8–16 ms), swung hat pocket',
    maxJitterMs: 22,
    snarePocketMinMs: 8,
    snarePocketMaxMs: 16,
    snareMicroJitterMs: 4.0,
    hihatPushPullMs: 9.0,
    hihatOffbeatPushMs: 7.5,
    bassLockFactor: 1.0,
  },
};

export const GROOVE_FEEL_OPTIONS: GrooveFeelProfile[] = [
  GROOVE_FEEL_PROFILES.tight,
  GROOVE_FEEL_PROFILES['laid-back-68'],
  GROOVE_FEEL_PROFILES['neo-soul'],
];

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
  grooveFeel?: GrooveFeelId;
  strumDirection?: StrumDirection;
  phraseProgress?: number;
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

/**
 * Breathing hi-hat wave multiplier: downbeat > upbeat > weak subdivision.
 */
export function getHiHatWaveMultiplier(
  stepIndex: number,
  timeSig: TimeSignature
): number {
  if (isDownbeatStep(stepIndex, timeSig)) return 1.08;
  if (timeSig === '6/8') {
    return stepIndex % 2 === 0 ? 1.0 : 0.8;
  }
  if (stepIndex % 4 === 0) return 1.0;
  if (stepIndex % 2 === 0) return 0.94;
  return 0.8;
}

/**
 * Subtle crescendo swell (+0% to +10% velocity) across a 4-bar phrase,
 * resetting gently at Bar 1 / Bar 5 / Bar 9 / Bar 13.
 */
export function getPhraseVelocityMultiplier(
  barIndex: number,
  stepIndex: number,
  stepsPerBar: number,
  humanizePct: number
): number {
  const h = clamp(humanizePct, 0, 100) / 100;
  if (h <= 0) return 1;
  const safeSteps = Math.max(1, stepsPerBar);
  const phraseBar = ((barIndex % 4) + 4) % 4;
  const progress = clamp((phraseBar * safeSteps + stepIndex) / (4 * safeSteps), 0, 1);
  return 1 + Math.pow(progress, 1.5) * 0.1 * h;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Total semitone movement between two sorted MIDI chord voicings.
 */
export function computeVoiceMovement(voicingA: number[], voicingB: number[]): number {
  if (voicingA.length === 0 || voicingB.length === 0) return 0;
  const sortedA = [...voicingA].sort((a, b) => a - b);
  const sortedB = [...voicingB].sort((a, b) => a - b);
  const minLen = Math.min(sortedA.length, sortedB.length);
  let pairedDist = 0;
  for (let i = 0; i < minLen; i++) {
    pairedDist += Math.abs(sortedB[i] - sortedA[i]);
  }
  if (sortedA.length === sortedB.length) {
    return pairedDist;
  }
  const longer = sortedB.length > sortedA.length ? sortedB : sortedA;
  const shorter = sortedB.length > sortedA.length ? sortedA : sortedB;
  let extraDist = 0;
  for (let i = minLen; i < longer.length; i++) {
    let best = Infinity;
    for (const ref of shorter) {
      best = Math.min(best, Math.abs(longer[i] - ref));
    }
    extraDist += best;
  }
  return pairedDist + extraDist;
}

/**
 * Chooses the chord inversion of nextVoicing that minimizes total semitone
 * movement relative to prevVoicing while keeping notes in a warm mid register.
 */
export function voiceLeadChord(prevVoicing: number[], nextVoicing: number[]): number[] {
  if (nextVoicing.length === 0) return [];
  const pitchClasses = Array.from(
    new Set(nextVoicing.map((n) => ((n % 12) + 12) % 12))
  ).sort((a, b) => a - b);

  const candidates: number[][] = [];
  const baseMin = 48;
  const baseMax = 79;

  for (let inv = 0; inv < pitchClasses.length; inv++) {
    const rotated = [
      ...pitchClasses.slice(inv),
      ...pitchClasses.slice(0, inv),
    ];
    for (let octave = 3; octave <= 5; octave++) {
      const candidate: number[] = [];
      let prevNote = -1;
      for (const pc of rotated) {
        let note = octave * 12 + pc;
        while (note <= prevNote) note += 12;
        candidate.push(note);
        prevNote = note;
      }
      // Shift whole candidate by octave if needed to fit [48, 79]
      const shiftedVariants = [candidate, candidate.map((n) => n - 12), candidate.map((n) => n + 12)];
      for (const variant of shiftedVariants) {
        const minN = variant[0];
        const maxN = variant[variant.length - 1];
        if (minN >= baseMin && maxN <= baseMax && maxN - minN <= 16) {
          candidates.push(variant);
        }
      }
    }
  }

  if (candidates.length === 0) {
    return [...nextVoicing].sort((a, b) => a - b);
  }

  let best = candidates[0];
  let bestScore = Infinity;

  for (const cand of candidates) {
    const movement = computeVoiceMovement(prevVoicing, cand);
    const registerPenalty = 0.15 * Math.abs(mean(cand) - 64);
    const score = movement + registerPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return [...best].sort((a, b) => a - b);
}

/**
 * Produces smooth voice-led chord voicings across a progression.
 */
export function voiceLeadProgression(chords: ParsedChord[]): number[][] {
  if (chords.length === 0) return [];
  const first = [...chords[0].voicingMidi].map((n) => {
    let val = n;
    while (val < 55) val += 12;
    while (val > 74) val -= 12;
    return val;
  }).sort((a, b) => a - b);

  const result: number[][] = [first];
  for (let i = 1; i < chords.length; i++) {
    result.push(voiceLeadChord(result[i - 1], chords[i].voicingMidi));
  }
  return result;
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

  const profile = GROOVE_FEEL_PROFILES[params.grooveFeel ?? 'laid-back-68'];
  const seed = params.seed ?? 4201;
  const saltBase = ROLE_SALT[params.role] + (params.chordToneIndex ?? 0) * 17;

  const rTime = seededRandom(seed, params.barIndex, params.stepIndex, saltBase);
  const rPocket = seededRandom(seed, params.barIndex, params.stepIndex, saltBase + 13);
  const rVel = seededRandom(seed, params.barIndex, params.stepIndex, saltBase + 29);

  // Micro-timing offset bounded by the selected GrooveFeelProfile
  const maxScaled = profile.maxJitterMs * h;
  const biasMs = (params.microTimingBiasMs ?? 0) * h;
  let offsetMs = (rTime * 2 - 1) * maxScaled + biasMs;

  if (params.role === 'snare') {
    const pocketSpan = profile.snarePocketMaxMs - profile.snarePocketMinMs;
    const pocketMs = (profile.snarePocketMinMs + rPocket * pocketSpan) * h;
    const micro = (rTime * 2 - 1) * profile.snareMicroJitterMs * h;
    offsetMs = clamp(pocketMs + micro + biasMs * 0.25, 0.5 * h, maxScaled);
  } else if (params.role === 'hihatClosed' || params.role === 'hihatOpen') {
    const pushPull = (rPocket * 2 - 1) * profile.hihatPushPullMs * h;
    const offbeatPush = params.stepIndex % 2 === 1 ? profile.hihatOffbeatPushMs * h : 0;
    offsetMs = clamp(pushPull + offbeatPush + biasMs * 0.5, -maxScaled, maxScaled);
  } else if (params.role === 'kick' || params.role === 'bass') {
    offsetMs = ((rTime * 2 - 1) * maxScaled + biasMs) * profile.bassLockFactor;
    if (profile.id === 'tight' && isDownbeatStep(params.stepIndex, params.timeSig)) {
      offsetMs *= 0.35;
    }
    offsetMs = clamp(offsetMs, -maxScaled, maxScaled);
  } else {
    offsetMs = clamp(offsetMs, -maxScaled, maxScaled);
  }

  // Chord strum spread (12–28 ms total spread when active), alternating down/up
  let strumOffsetMs = 0;
  const chordSize = params.chordSize ?? 1;
  const chordIdx = params.chordToneIndex ?? 0;
  if (params.role === 'keys' && isStrummedPatch(params.keysPatch) && chordSize > 1) {
    const totalSpreadMs = MIN_STRUM_MS + (MAX_STRUM_MS - MIN_STRUM_MS) * h;
    const strumOrder =
      params.strumDirection === 'up' ? chordSize - 1 - chordIdx : chordIdx;
    strumOffsetMs = (strumOrder / (chordSize - 1)) * totalSpreadMs;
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

  if (params.role === 'hihatClosed' || params.role === 'hihatOpen') {
    const waveMult = getHiHatWaveMultiplier(params.stepIndex, params.timeSig);
    velocity *= 1 + (waveMult - 1) * h;
  }

  if (params.role === 'bass') {
    velocity += (rPocket * 2 - 1) * bassVariation * h;
  }

  if (params.role === 'keys' && chordSize > 1) {
    // Slight organic voicing roll-off on top chord tones
    velocity += (rPocket * 2 - 1) * 5 * h - chordIdx * 1.2 * h;
  }

  if (params.phraseProgress !== undefined && params.phraseProgress > 0) {
    const progress = clamp(params.phraseProgress, 0, 1);
    velocity *= 1 + Math.pow(progress, 1.5) * 0.1 * h;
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
