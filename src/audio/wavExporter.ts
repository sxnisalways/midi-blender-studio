import type { MusicalKey, TimeSignature } from '../data/styleDna';
import type { GeneratedSequence, TrackId } from '../midi/patternEngine';

const DEFAULT_SAMPLE_RATE = 44100;

function midiToFreq(midiNote: number): number {
  return 440 * Math.pow(2, (midiNote - 69) / 12);
}

function clampSample(v: number): number {
  if (v > 1) return 1;
  if (v < -1) return -1;
  return v;
}

/**
 * Deterministic PRNG for noise bursts (ensures identical WAV output in Node and browser).
 */
function nextNoise(seedRef: { state: number }): number {
  let x = seedRef.state | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  seedRef.state = x;
  return ((x >>> 0) / 0xffffffff) * 2 - 1;
}

/**
 * Encodes stereo Float32Array PCM buffers into a standard 44.1 kHz 16-bit RIFF/WAVE Uint8Array.
 */
export function encodePcm16Wav(
  left: Float32Array,
  right: Float32Array,
  sampleRate = DEFAULT_SAMPLE_RATE
): Uint8Array {
  const numSamples = Math.min(left.length, right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  // RIFF chunk descriptor
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');

  // fmt sub-chunk
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.round(clampSample(left[i]) * 32767);
    const r = Math.round(clampSample(right[i]) * 32767);
    view.setInt16(offset, l, true);
    view.setInt16(offset + 2, r, true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}

function addSample(
  left: Float32Array,
  right: Float32Array,
  idx: number,
  sample: number,
  pan = 0
): void {
  if (idx < 0 || idx >= left.length) return;
  const lGain = pan <= 0 ? 1 : 1 - pan * 0.45;
  const rGain = pan >= 0 ? 1 : 1 + pan * 0.45;
  left[idx] += sample * lGain;
  right[idx] += sample * rGain;
}

function renderWoodblockClick(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  sampleRate: number,
  accent: boolean
): void {
  const durSamples = Math.min(left.length - startSample, Math.floor(sampleRate * 0.065));
  if (durSamples <= 0) return;
  const freq = accent ? 1480 : 1040;
  const gain = accent ? 0.52 : 0.36;
  for (let i = 0; i < durSamples; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 75);
    const tone = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 1.52 * t);
    addSample(left, right, startSample + i, tone * env * gain, 0);
  }
}

function renderDrumHit(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  midiNote: number,
  velocity: number,
  sampleRate: number,
  noiseSeed: { state: number }
): void {
  const gain = (velocity / 127) * 0.68;

  if (midiNote === 36) {
    // Kick: warm punchy sine pitch drop
    const dur = Math.floor(sampleRate * 0.24);
    let phase = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const freq = 46 + 115 * Math.exp(-t * 34);
      phase += (2 * Math.PI * freq) / sampleRate;
      const env = Math.exp(-t * 14);
      addSample(left, right, startSample + i, Math.sin(phase) * env * gain * 1.08, 0);
    }
    return;
  }

  if (midiNote === 38) {
    // Snare: body + noise burst
    const dur = Math.floor(sampleRate * 0.19);
    let prevNoise = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const body = Math.sin(2 * Math.PI * (188 - 32 * t) * t) * Math.exp(-t * 28);
      const raw = nextNoise(noiseSeed);
      const hp = raw - prevNoise * 0.6;
      prevNoise = raw;
      const noise = hp * Math.exp(-t * 20);
      addSample(left, right, startSample + i, (body * 0.55 + noise * 0.52) * gain, -0.05);
    }
    return;
  }

  if (midiNote === 37) {
    // RIM / Side Stick: crisp wooden click
    const dur = Math.floor(sampleRate * 0.055);
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 88);
      const woody =
        Math.sin(2 * Math.PI * 820 * t) * 0.65 + Math.sin(2 * Math.PI * 1640 * t) * 0.35;
      addSample(left, right, startSample + i, woody * env * gain * 0.85, 0.12);
    }
    return;
  }

  if (midiNote === 42) {
    // Closed Hi-Hat: short metallic noise
    const dur = Math.floor(sampleRate * 0.055);
    let prev = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const raw = nextNoise(noiseSeed);
      const hp = raw - prev * 0.85;
      prev = raw;
      const env = Math.exp(-t * 68);
      addSample(left, right, startSample + i, hp * env * gain * 0.38, 0.25);
    }
    return;
  }

  if (midiNote === 46 || midiNote === 49) {
    // Open Hi-Hat / Crash: shimmering longer noise
    const isCrash = midiNote === 49;
    const dur = Math.floor(sampleRate * (isCrash ? 0.65 : 0.26));
    let prev = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const raw = nextNoise(noiseSeed);
      const hp = raw - prev * 0.8;
      prev = raw;
      const env = Math.exp(-t * (isCrash ? 4.8 : 11));
      addSample(left, right, startSample + i, hp * env * gain * (isCrash ? 0.3 : 0.36), isCrash ? -0.22 : 0.28);
    }
    return;
  }

  // Toms (45 / 47) or fallback perc
  const startFreq = midiNote === 47 ? 155 : midiNote === 45 ? 118 : 220;
  const dur = Math.floor(sampleRate * 0.22);
  let phase = 0;
  for (let i = 0; i < dur; i++) {
    const t = i / sampleRate;
    const freq = startFreq * 0.65 + startFreq * 0.35 * Math.exp(-t * 22);
    phase += (2 * Math.PI * freq) / sampleRate;
    const env = Math.exp(-t * 12);
    addSample(left, right, startSample + i, Math.sin(phase) * env * gain * 0.72, midiNote === 47 ? -0.15 : 0.18);
  }
}

function renderBassNote(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  durSamples: number,
  midiNote: number,
  velocity: number,
  sampleRate: number
): void {
  const freq = midiToFreq(midiNote);
  const gain = (velocity / 127) * 0.36;
  const totalSamples = Math.min(left.length - startSample, durSamples + Math.floor(sampleRate * 0.04));
  if (totalSamples <= 0) return;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.008);
    const bodyDecay = Math.exp(-t * 2.8);
    const release = i > durSamples ? Math.max(0, 1 - (i - durSamples) / (sampleRate * 0.04)) : 1;
    const env = attack * bodyDecay * release;
    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.8 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.22 * Math.exp(-t * 5);
    addSample(left, right, startSample + i, wave * env * gain, -0.04);
  }
}

function renderKeysNote(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  durSamples: number,
  midiNote: number,
  velocity: number,
  sampleRate: number
): void {
  const freq = midiToFreq(midiNote);
  const gain = (velocity / 127) * 0.13;
  const totalSamples = Math.min(left.length - startSample, durSamples + Math.floor(sampleRate * 0.09));
  if (totalSamples <= 0) return;

  const pan = ((midiNote % 12) - 5.5) / 14;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.014);
    const decay = Math.exp(-t * 1.45);
    const release = i > durSamples ? Math.max(0, 1 - (i - durSamples) / (sampleRate * 0.09)) : 1;
    const env = attack * decay * release;
    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.72 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.2 * Math.exp(-t * 3.5) +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.08 * Math.exp(-t * 6);
    addSample(left, right, startSample + i, wave * env * gain, pan);
  }
}

/**
 * Renders a GeneratedSequence offline into a standard 44.1 kHz 16-bit stereo WAV byte array.
 * Uses deterministic pure-TS PCM synthesis so both iPad Safari and Node/Vitest render fast
 * with zero risk of AudioContext suspension or OOM.
 */
export async function renderSequenceToWavBytes(options: {
  sequence: GeneratedSequence;
  bpm: number;
  timeSignature: TimeSignature;
  targetTrack?: TrackId | 'all';
  includeCountIn?: boolean;
  sampleRate?: number;
}): Promise<Uint8Array> {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const targetTrack = options.targetTrack ?? 'all';
  const includeCountIn = Boolean(options.includeCountIn);
  const { sequence, timeSignature, bpm } = options;

  const totalBars = sequence.ticksPerBar > 0 ? sequence.totalTicks / sequence.ticksPerBar : 0;
  const fallbackBeatsPerBar = timeSignature === '6/8' ? 3 : 4;
  const fallbackBarMs = (fallbackBeatsPerBar * 60000) / Math.max(40, bpm);
  const barDurationMs = totalBars > 0 ? sequence.totalMs / totalBars : fallbackBarMs;

  const countInMs = includeCountIn ? barDurationMs : 0;
  const tailMs = 250;
  const totalDurationMs = Math.max(barDurationMs, sequence.totalMs) + countInMs + tailMs;
  const totalSamples = Math.max(1, Math.ceil((totalDurationMs / 1000) * sampleRate));

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const noiseSeed = { state: 133791 };

  // Optional 1-bar woodblock count-in prepended before bar 1
  if (includeCountIn) {
    const clicksPerBar = timeSignature === '6/8' ? 6 : 4;
    const clickSpacingMs = barDurationMs / clicksPerBar;
    for (let c = 0; c < clicksPerBar; c++) {
      const clickMs = c * clickSpacingMs;
      const startSample = Math.floor((clickMs / 1000) * sampleRate);
      const isAccent = c === 0 || (timeSignature === '6/8' && c === 3);
      renderWoodblockClick(left, right, startSample, sampleRate, isAccent);
    }
  }

  for (const ev of sequence.events) {
    if (targetTrack !== 'all' && ev.track !== targetTrack) continue;
    const startMs = ev.startMs + countInMs;
    const startSample = Math.floor((startMs / 1000) * sampleRate);
    const durSamples = Math.max(32, Math.floor((ev.durationMs / 1000) * sampleRate));

    if (ev.track === 'drums') {
      renderDrumHit(left, right, startSample, ev.midiNote, ev.velocity, sampleRate, noiseSeed);
    } else if (ev.track === 'bass') {
      renderBassNote(left, right, startSample, durSamples, ev.midiNote, ev.velocity, sampleRate);
    } else if (ev.track === 'keys') {
      renderKeysNote(left, right, startSample, durSamples, ev.midiNote, ev.velocity, sampleRate);
    }
  }

  // Soft-saturate master bus to prevent harsh clipping
  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh(left[i]);
    right[i] = Math.tanh(right[i]);
  }

  return encodePcm16Wav(left, right, sampleRate);
}

export function buildWavFilename(options: {
  targetTrack: TrackId | 'all';
  timeSignature: TimeSignature;
  key: MusicalKey;
  bpm: number;
  totalBars: number;
}): string {
  const trackLabel = options.targetTrack === 'all' ? 'mix' : options.targetTrack;
  const sig = options.timeSignature.replace('/', '-');
  return `midi-blender-song-${trackLabel}-${sig}-${options.key}-${Math.round(options.bpm)}bpm-${options.totalBars}bars.wav`;
}

export function downloadWavFile(bytes: Uint8Array, filename: string): void {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
