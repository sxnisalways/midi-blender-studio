import {
  BassPatchId,
  DrumLane,
  DRUM_NOTE_MAP,
  getBassPatchMeta,
  getKeysPatchMeta,
  KeysPatchId,
  TimeSignature,
} from '../data/styleDna';

export interface TapTempoResult {
  bpm: number | null;
  taps: number[];
}

/**
 * Pure rolling-average Tap Tempo calculation.
 * Resets tap history if idle longer than resetGapMs (default 2500ms).
 * Clamps output BPM between minBpm (40) and maxBpm (200).
 */
export function computeTapTempoBpm(
  prevTapsMs: number[],
  nowMs: number,
  minBpm = 40,
  maxBpm = 200,
  resetGapMs = 2500
): TapTempoResult {
  const last = prevTapsMs[prevTapsMs.length - 1];
  const base =
    last !== undefined && nowMs - last > resetGapMs ? [] : [...prevTapsMs];
  const taps = [...base, nowMs].slice(-6);
  if (taps.length < 3) {
    return { bpm: null, taps };
  }
  const intervals: number[] = [];
  for (let i = 1; i < taps.length; i++) {
    const diff = taps[i] - taps[i - 1];
    if (diff > 50) intervals.push(diff);
  }
  if (intervals.length < 2) {
    return { bpm: null, taps };
  }
  const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const rawBpm = 60_000 / avgMs;
  const bpm = Math.max(minBpm, Math.min(maxBpm, Math.round(rawBpm)));
  return { bpm, taps };
}
import {
  buildPatternSequence,
  GeneratedSequence,
  getEffectiveBpm,
  isTrackAudible,
  ScheduledNoteEvent,
  SequenceConfig,
  TrackId,
  TrackMixerState,
} from '../midi/patternEngine';
import type { Sf2PresetSelection, Sf2Slot } from '../storage/sf2Store';

export type EngineMode = 'SF2' | 'SAMPLE' | 'SYNTH';

export interface Sf2PresetOption {
  bank: number;
  program: number;
  name: string;
}

/**
 * Pure category filter for picking Drums kits, Bass presets, and Piano/Keys presets
 * from a shared General MIDI SoundFont (e.g. GeneralUser-GS.sf2).
 */
export function filterPresetsForTrack(
  presets: Sf2PresetOption[],
  track: 'drums' | 'bass' | 'keys',
  showAll = false
): Sf2PresetOption[] {
  if (!presets.length) return [];

  if (track === 'drums') {
    if (showAll) {
      return [...presets].sort((a, b) => {
        const aDrum = a.bank >= 128 ? 0 : 1;
        const bDrum = b.bank >= 128 ? 0 : 1;
        if (aDrum !== bDrum) return aDrum - bDrum;
        return a.bank !== b.bank ? a.bank - b.bank : a.program - b.program;
      });
    }
    const drumBank = presets.filter((p) => p.bank >= 128);
    return drumBank.length > 0 ? drumBank : [...presets];
  }

  const melodic = presets.filter((p) => p.bank < 128);
  const melodicPool = melodic.length > 0 ? melodic : [...presets];

  if (showAll) {
    return melodicPool;
  }

  if (track === 'bass') {
    const matched = melodicPool.filter(
      (p) => (p.program >= 32 && p.program <= 39) || /bass/i.test(p.name)
    );
    return matched.length > 0 ? matched : melodicPool;
  }

  // track === 'keys'
  const matched = melodicPool.filter(
    (p) => (p.program >= 0 && p.program <= 31) || (p.program >= 88 && p.program <= 95)
  );
  return matched.length > 0 ? matched : melodicPool;
}

export interface EffectsState {
  reverb: number; // 0..100
  chorus: number; // 0..100
  tone: number; // 0..100
}

export interface AudioLoopMixerState {
  volume: number; // 0..100
  muted: boolean;
  solo: boolean;
  sourceBpm: number;
  syncBpm: boolean;
}

export function computeWaveformPeaks(buffer: AudioBuffer, bars = 96): number[] {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const total = ch0.length;
  if (total <= 0 || bars <= 0) return [];
  const blockSize = Math.max(1, Math.floor(total / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = i === bars - 1 ? total : Math.min(total, start + blockSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    for (let j = start; j < end; j += stride) {
      const s0 = Math.abs(ch0[j] ?? 0);
      const s1 = ch1 ? Math.abs(ch1[j] ?? 0) : s0;
      const val = Math.max(s0, s1);
      if (val > peak) peak = val;
    }
    if (peak > maxPeak) maxPeak = peak;
    peaks.push(peak);
  }
  return peaks.map((p) => Number((p / maxPeak).toFixed(3)));
}

interface RawSf2Patch {
  bankMSB?: number;
  bankLSB?: number;
  program?: number;
  name?: string;
  isGMGSDrum?: boolean;
  isDrum?: boolean;
}

type Sf2SynthLike = {
  soundBankManager: {
    addSoundBank(soundBankBuffer: ArrayBuffer, id: string, bankOffset?: number): Promise<void>;
  };
  presetList?: RawSf2Patch[];
  midiChannels?: Array<{
    setDrums?(isDrum: boolean): void;
  }>;
  eventHandler?: {
    addEvent?(event: string, id: string, callback: (data: RawSf2Patch[]) => void): void;
    removeEvent?(event: string, id: string): void;
  };
  isReady: Promise<unknown>;
  connect(destination: AudioNode): void;
  disconnect(destination?: AudioNode): void;
  noteOn(channel: number, midiNote: number, velocity: number): void;
  noteOff(channel: number, midiNote: number): void;
  programChange(channel: number, programNumber: number): void;
  controllerChange(channel: number, controller: number, value: number): void;
  stopAll(force?: boolean): void;
  destroy(): void;
};

function normalizeSf2Presets(rawList: RawSf2Patch[] | undefined): Sf2PresetOption[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const seen = new Set<string>();
  const out: Sf2PresetOption[] = [];
  for (const p of rawList) {
    const bank = p.isGMGSDrum ? 128 : Math.max(0, Math.min(128, Math.round(p.bankMSB ?? 0)));
    const program = Math.max(0, Math.min(127, Math.round(p.program ?? 0)));
    const key = `${bank}:${program}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const name = (p.name ?? '').trim() || `Preset ${program}`;
    out.push({ bank, program, name });
  }
  out.sort((a, b) => (a.bank !== b.bank ? a.bank - b.bank : a.program - b.program));
  return out;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createReverbImpulse(ctx: AudioContext, durationSec = 2.1, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

type DrumSampleKey = DrumLane | 'tomMid' | 'tomLow' | 'crash';

function buildDrumSamples(ctx: AudioContext): Record<DrumSampleKey, AudioBuffer> {
  const sr = ctx.sampleRate;

  // Punchy acoustic/indie kick
  const kickBuf = ctx.createBuffer(1, Math.floor(sr * 0.35), sr);
  const kick = kickBuf.getChannelData(0);
  let kPhase = 0;
  for (let i = 0; i < kick.length; i++) {
    const t = i / sr;
    const freq = 48 + 115 * Math.exp(-t * 28);
    kPhase += (2 * Math.PI * freq) / sr;
    const env = Math.exp(-t * 9.5);
    const click = Math.exp(-t * 140) * (Math.random() * 2 - 1) * 0.25;
    kick[i] = Math.tanh((Math.sin(kPhase) * env + click) * 1.35) * 0.9;
  }

  // Warm snappy snare
  const snareBuf = ctx.createBuffer(1, Math.floor(sr * 0.28), sr);
  const snare = snareBuf.getChannelData(0);
  let sPhase = 0;
  for (let i = 0; i < snare.length; i++) {
    const t = i / sr;
    const freq = 185 + 90 * Math.exp(-t * 40);
    sPhase += (2 * Math.PI * freq) / sr;
    const body = Math.sin(sPhase) * Math.exp(-t * 22) * 0.45;
    const noise = (Math.random() * 2 - 1) * Math.exp(-t * 14) * 0.65;
    snare[i] = Math.tanh((body + noise) * 1.2) * 0.8;
  }

  // Crisp closed hi-hat
  const chhBuf = ctx.createBuffer(1, Math.floor(sr * 0.085), sr);
  const chh = chhBuf.getChannelData(0);
  let prevNoise = 0;
  for (let i = 0; i < chh.length; i++) {
    const t = i / sr;
    const raw = Math.random() * 2 - 1;
    const hp = raw - prevNoise * 0.85;
    prevNoise = raw;
    chh[i] = hp * Math.exp(-t * 52) * 0.55;
  }

  // Airy open hi-hat
  const ohhBuf = ctx.createBuffer(1, Math.floor(sr * 0.36), sr);
  const ohh = ohhBuf.getChannelData(0);
  prevNoise = 0;
  for (let i = 0; i < ohh.length; i++) {
    const t = i / sr;
    const raw = Math.random() * 2 - 1;
    const hp = raw - prevNoise * 0.82;
    prevNoise = raw;
    ohh[i] = hp * Math.exp(-t * 9.5) * 0.48;
  }

  // Crisp acoustic Rimshot / Side Stick (MIDI 37)
  const percBuf = ctx.createBuffer(1, Math.floor(sr * 0.11), sr);
  const perc = percBuf.getChannelData(0);
  for (let i = 0; i < perc.length; i++) {
    const t = i / sr;
    const stickClick = Math.sin(2 * Math.PI * 1680 * t) * Math.exp(-t * 110) * 0.52;
    const woodBody = Math.sin(2 * Math.PI * 410 * t) * Math.exp(-t * 58) * 0.45;
    const transient = (Math.random() * 2 - 1) * Math.exp(-t * 160) * 0.28;
    perc[i] = Math.tanh((stickClick + woodBody + transient) * 1.15) * 0.82;
  }

  // Mid tom (MIDI 47)
  const tomMidBuf = ctx.createBuffer(1, Math.floor(sr * 0.32), sr);
  const tomMid = tomMidBuf.getChannelData(0);
  let tmPhase = 0;
  for (let i = 0; i < tomMid.length; i++) {
    const t = i / sr;
    const freq = 122 + 95 * Math.exp(-t * 20);
    tmPhase += (2 * Math.PI * freq) / sr;
    tomMid[i] = Math.tanh(Math.sin(tmPhase) * Math.exp(-t * 10.5) * 1.25) * 0.78;
  }

  // Low floor tom (MIDI 45)
  const tomLowBuf = ctx.createBuffer(1, Math.floor(sr * 0.38), sr);
  const tomLow = tomLowBuf.getChannelData(0);
  let tlPhase = 0;
  for (let i = 0; i < tomLow.length; i++) {
    const t = i / sr;
    const freq = 86 + 72 * Math.exp(-t * 18);
    tlPhase += (2 * Math.PI * freq) / sr;
    tomLow[i] = Math.tanh(Math.sin(tlPhase) * Math.exp(-t * 8.5) * 1.25) * 0.82;
  }

  // Warm wash crash cymbal (MIDI 49)
  const crashBuf = ctx.createBuffer(1, Math.floor(sr * 0.95), sr);
  const crash = crashBuf.getChannelData(0);
  prevNoise = 0;
  for (let i = 0; i < crash.length; i++) {
    const t = i / sr;
    const raw = Math.random() * 2 - 1;
    const hp = raw - prevNoise * 0.78;
    prevNoise = raw;
    const shimmer = Math.sin(2 * Math.PI * 5200 * t) * 0.08 + Math.sin(2 * Math.PI * 7350 * t) * 0.06;
    crash[i] = (hp * 0.55 + shimmer) * Math.exp(-t * 3.4) * 0.5;
  }

  return {
    kick: kickBuf,
    snare: snareBuf,
    hihatClosed: chhBuf,
    hihatOpen: ohhBuf,
    perc: percBuf,
    tomMid: tomMidBuf,
    tomLow: tomLowBuf,
    crash: crashBuf,
  };
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private mode: EngineMode = 'SAMPLE';
  private sf2Synths: Record<Sf2Slot, Sf2SynthLike | null> = {
    master: null,
    drums: null,
    bass: null,
    keys: null,
  };
  private sf2Presets: Record<Sf2Slot, Sf2PresetOption[]> = {
    master: [],
    drums: [],
    bass: [],
    keys: [],
  };
  private sf2SelectedPreset: Partial<Record<Sf2Slot, Sf2PresetSelection>> = {};
  private workletLoaded = false;

  private toneFilter: BiquadFilterNode | null = null;
  private chorusWet: GainNode | null = null;
  private reverbWet: GainNode | null = null;
  private fxInput: GainNode | null = null;
  private trackGains: Record<TrackId, GainNode | null> = {
    drums: null,
    bass: null,
    keys: null,
  };
  private audioLoopGain: GainNode | null = null;
  private audioLoopBuffer: AudioBuffer | null = null;
  private audioLoopSource: AudioBufferSourceNode | null = null;
  private audioLoopMixer: AudioLoopMixerState = {
    volume: 85,
    muted: false,
    solo: false,
    sourceBpm: 120,
    syncBpm: true,
  };
  private drumSamples: Record<DrumSampleKey, AudioBuffer> | null = null;

  private fx: EffectsState = { reverb: 28, chorus: 22, tone: 76 };
  private mixer: Record<TrackId, TrackMixerState> = {
    drums: { volume: 88, muted: false, solo: false },
    bass: { volume: 82, muted: false, solo: false },
    keys: { volume: 78, muted: false, solo: false },
  };
  private bassPatch: BassPatchId = 'finger-bass';
  private keysPatch: KeysPatchId = 'clean-guitar';

  private sequenceConfig: SequenceConfig | null = null;
  private sequence: GeneratedSequence | null = null;
  private customSequence: GeneratedSequence | null = null;
  private customBars: number | null = null;
  private customTimeSig: TimeSignature | null = null;
  private customBpm: number | null = null;
  private customHalfTime: boolean | null = null;

  private metronomeEnabled = false;
  private lastClickBeatKey = '';
  private countInTimer: ReturnType<typeof setTimeout> | null = null;
  private countInResolve: ((completed: boolean) => void) | null = null;

  private playing = false;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private loopStartTime = 0;
  private lastScheduledMs = -1;
  private lastUiStepKey = '';
  private activeTimeouts = new Set<ReturnType<typeof setTimeout>>();

  private modeListeners = new Set<(mode: EngineMode) => void>();
  private stepListeners = new Set<(bar: number, step: number) => void>();
  private presetListListeners = new Set<(slot: Sf2Slot, presets: Sf2PresetOption[]) => void>();

  getMode(): EngineMode {
    return this.mode;
  }

  getSlotPresets(slot: Sf2Slot): Sf2PresetOption[] {
    return this.sf2Presets[slot] ?? [];
  }

  onPresetListChange(cb: (slot: Sf2Slot, presets: Sf2PresetOption[]) => void): () => void {
    this.presetListListeners.add(cb);
    return () => this.presetListListeners.delete(cb);
  }

  private emitPresetList(slot: Sf2Slot, presets: Sf2PresetOption[]): void {
    this.sf2Presets[slot] = presets;
    for (const cb of this.presetListListeners) cb(slot, presets);
  }

  private setMode(next: EngineMode): void {
    if (this.mode === next) return;
    this.mode = next;
    for (const cb of this.modeListeners) cb(next);
  }

  onModeChange(cb: (mode: EngineMode) => void): () => void {
    this.modeListeners.add(cb);
    return () => this.modeListeners.delete(cb);
  }

  onStepChange(cb: (bar: number, step: number) => void): () => void {
    this.stepListeners.add(cb);
    return () => this.stepListeners.delete(cb);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  async ensureAudioReady(): Promise<void> {
    if (typeof window === 'undefined') {
      this.setMode('SYNTH');
      return;
    }

    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) {
        this.setMode('SYNTH');
        return;
      }
      this.ctx = new AudioCtor();
      this.setupAudioGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  /**
   * Synchronously creates/resumes AudioContext and plays a silent 1-sample
   * buffer on the first user gesture to unlock WebKit / iPad Safari Web Audio.
   */
  warmUpAudio(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) {
        this.setMode('SYNTH');
        return;
      }
      this.ctx = new AudioCtor();
      this.setupAudioGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore unlock errors
    }
  }

  private setupAudioGraph(ctx: AudioContext): void {
    const fxInput = ctx.createGain();
    fxInput.gain.value = 1;

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.Q.value = 0.85;

    // Subtle stereo chorus via modulated delay
    const chorusDelay = ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.018;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 1.15;
    const chorusLfoDepth = ctx.createGain();
    chorusLfoDepth.gain.value = 0.0045;
    chorusLfo.connect(chorusLfoDepth);
    chorusLfoDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();

    const chorusWet = ctx.createGain();

    // Procedural plate reverb
    const reverbConvolver = ctx.createConvolver();
    reverbConvolver.buffer = createReverbImpulse(ctx);
    const reverbWet = ctx.createGain();

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;

    // Routing: fxInput -> toneFilter -> (dry + chorus + reverb) -> masterGain -> destination
    fxInput.connect(toneFilter);
    toneFilter.connect(masterGain);

    toneFilter.connect(chorusDelay);
    chorusDelay.connect(chorusWet);
    chorusWet.connect(masterGain);

    toneFilter.connect(reverbConvolver);
    reverbConvolver.connect(reverbWet);
    reverbWet.connect(masterGain);

    masterGain.connect(ctx.destination);

    this.fxInput = fxInput;
    this.toneFilter = toneFilter;
    this.chorusWet = chorusWet;
    this.reverbWet = reverbWet;

    (['drums', 'bass', 'keys'] as TrackId[]).forEach((track) => {
      const g = ctx.createGain();
      g.connect(fxInput);
      this.trackGains[track] = g;
    });

    const audioLoopGain = ctx.createGain();
    audioLoopGain.gain.value = 0.85;
    audioLoopGain.connect(masterGain);
    this.audioLoopGain = audioLoopGain;

    try {
      this.drumSamples = buildDrumSamples(ctx);
      if (!this.hasAnySf2()) this.setMode('SAMPLE');
    } catch {
      if (!this.hasAnySf2()) this.setMode('SYNTH');
    }

    this.applyEffects();
    this.applyMixer();
  }

  private hasAnySf2(): boolean {
    return Boolean(
      this.sf2Synths.master ||
        this.sf2Synths.drums ||
        this.sf2Synths.bass ||
        this.sf2Synths.keys
    );
  }

  private getSynthForTrack(track: TrackId): Sf2SynthLike | null {
    return this.sf2Synths[track] ?? this.sf2Synths.master ?? null;
  }

  private stopAllSynths(): void {
    (['master', 'drums', 'bass', 'keys'] as Sf2Slot[]).forEach((slot) => {
      const synth = this.sf2Synths[slot];
      if (!synth) return;
      try {
        synth.stopAll(true);
      } catch {
        // ignore
      }
    });
  }

  private disposeSynthSlot(slot: Sf2Slot): void {
    const synth = this.sf2Synths[slot];
    if (synth) {
      try {
        synth.eventHandler?.removeEvent?.('presetListChange', `mbs-presets-${slot}`);
        synth.stopAll(true);
        synth.disconnect();
        synth.destroy();
      } catch {
        // ignore cleanup errors
      }
      this.sf2Synths[slot] = null;
    }
    delete this.sf2SelectedPreset[slot];
    this.emitPresetList(slot, []);

    if (slot === 'master') {
      (['drums', 'bass', 'keys'] as const).forEach((track) => {
        if (!this.sf2Synths[track]) {
          delete this.sf2SelectedPreset[track];
        }
      });
    } else if (this.sf2Synths.master) {
      this.restoreDefaultTrackChannel(slot, this.sf2Synths.master);
    }
  }

  setEffects(fx: EffectsState): void {
    this.fx = {
      reverb: clamp(fx.reverb, 0, 100),
      chorus: clamp(fx.chorus, 0, 100),
      tone: clamp(fx.tone, 0, 100),
    };
    this.applyEffects();
  }

  private applyEffects(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.toneFilter) {
      // Logarithmic cutoff 400 Hz -> 18,000 Hz
      const norm = this.fx.tone / 100;
      const freq = 400 * Math.pow(45, norm);
      this.toneFilter.frequency.setTargetAtTime(freq, now, 0.02);
    }
    if (this.reverbWet) {
      this.reverbWet.gain.setTargetAtTime((this.fx.reverb / 100) * 0.55, now, 0.02);
    }
    if (this.chorusWet) {
      this.chorusWet.gain.setTargetAtTime((this.fx.chorus / 100) * 0.45, now, 0.02);
    }
  }

  setMixer(mixer: Record<TrackId, TrackMixerState>): void {
    this.mixer = mixer;
    this.applyMixer();
  }

  setAudioLoopMixer(state: AudioLoopMixerState): void {
    this.audioLoopMixer = state;
    this.applyMixer();
    this.updateAudioLoopPlaybackRate();
  }

  setMetronomeEnabled(enabled: boolean): void {
    this.metronomeEnabled = enabled;
  }

  private getEffectivePlaybackBpm(): number {
    if (this.customBpm !== null) {
      return getEffectiveBpm(this.customBpm, Boolean(this.customHalfTime));
    }
    if (!this.sequenceConfig) return 120;
    return getEffectiveBpm(this.sequenceConfig.bpm, this.sequenceConfig.halfTime);
  }

  private computeAudioLoopRate(): number {
    if (!this.audioLoopMixer.syncBpm || (!this.sequenceConfig && this.customBpm === null)) return 1;
    const effBpm = this.getEffectivePlaybackBpm();
    const srcBpm = Math.max(40, Math.min(200, this.audioLoopMixer.sourceBpm || 120));
    return clamp(effBpm / srcBpm, 0.25, 4);
  }

  private updateAudioLoopPlaybackRate(): void {
    if (!this.audioLoopSource || !this.ctx) return;
    try {
      this.audioLoopSource.playbackRate.setTargetAtTime(
        this.computeAudioLoopRate(),
        this.ctx.currentTime,
        0.02
      );
    } catch {
      this.audioLoopSource.playbackRate.value = this.computeAudioLoopRate();
    }
  }

  private applyMixer(): void {
    const anySolo =
      Boolean(this.mixer.drums.solo) ||
      Boolean(this.mixer.bass.solo) ||
      Boolean(this.mixer.keys.solo) ||
      Boolean(this.audioLoopMixer.solo);

    (['drums', 'bass', 'keys'] as TrackId[]).forEach((track) => {
      const state = this.mixer[track];
      const audible = anySolo ? Boolean(state.solo) : isTrackAudible(track, this.mixer);
      const gainVal = audible ? clamp(state.volume, 0, 100) / 100 : 0;
      const node = this.trackGains[track];
      if (node && this.ctx) {
        node.gain.setTargetAtTime(gainVal, this.ctx.currentTime, 0.015);
      }
      const ch = track === 'drums' ? 9 : track === 'bass' ? 0 : 1;
      const synth = this.getSynthForTrack(track);
      if (synth) {
        synth.controllerChange(ch, 7, Math.round(gainVal * 127));
      }
    });

    if (this.audioLoopGain && this.ctx) {
      const loopAudible = anySolo
        ? Boolean(this.audioLoopMixer.solo)
        : !this.audioLoopMixer.muted;
      const loopGainVal = loopAudible
        ? clamp(this.audioLoopMixer.volume, 0, 100) / 100
        : 0;
      this.audioLoopGain.gain.setTargetAtTime(loopGainVal, this.ctx.currentTime, 0.015);
    }
  }

  setPatches(bassPatch: BassPatchId, keysPatch: KeysPatchId): void {
    this.bassPatch = bassPatch;
    this.keysPatch = keysPatch;
    const bassSynth = this.getSynthForTrack('bass');
    const keysSynth = this.getSynthForTrack('keys');
    if (bassSynth && !this.sf2SelectedPreset.bass) {
      bassSynth.controllerChange(0, 0, 0);
      bassSynth.controllerChange(0, 32, 0);
      bassSynth.programChange(0, getBassPatchMeta(bassPatch).gmProgram);
    }
    if (keysSynth && !this.sf2SelectedPreset.keys) {
      keysSynth.controllerChange(1, 0, 0);
      keysSynth.controllerChange(1, 32, 0);
      keysSynth.programChange(1, getKeysPatchMeta(keysPatch).gmProgram);
    }
  }

  private applyChannelPresetOnSynth(
    synth: Sf2SynthLike,
    ch: number,
    isDrumBank: boolean,
    bankMsb: number,
    prog: number
  ): void {
    try {
      synth.midiChannels?.[ch]?.setDrums?.(isDrumBank);
    } catch {
      // Ignore if mock/older worklet lacks setDrums
    }
    if (isDrumBank) {
      synth.controllerChange(ch, 0, 0);
      synth.controllerChange(ch, 32, 0);
    } else {
      synth.controllerChange(ch, 0, bankMsb & 0x7f);
      synth.controllerChange(ch, 32, 0);
    }
    synth.programChange(ch, prog);
  }

  private restoreDefaultTrackChannel(slot: 'drums' | 'bass' | 'keys', synth: Sf2SynthLike): void {
    if (slot === 'drums') {
      this.applyChannelPresetOnSynth(synth, 9, true, 0, 0);
    } else if (slot === 'bass') {
      this.applyChannelPresetOnSynth(
        synth,
        0,
        false,
        0,
        getBassPatchMeta(this.bassPatch).gmProgram
      );
    } else {
      this.applyChannelPresetOnSynth(
        synth,
        1,
        false,
        0,
        getKeysPatchMeta(this.keysPatch).gmProgram
      );
    }
  }

  /**
   * Selects a specific SF2 Bank & Program for a slot.
   * When a track slot ('drums' | 'bass' | 'keys') has no dedicated .sf2 loaded
   * and the 'master' .sf2 IS loaded, routes the bank/program strictly to that
   * track's isolated MIDI channel on the shared master synth (drums=CH 9, bass=CH 0, keys=CH 1).
   * For drums (MIDI channel 9), supports Bank 0 custom drum kits by calling setDrums(false).
   */
  setSlotPreset(slot: Sf2Slot, bank: number, program: number, name?: string): void {
    const safeBank = Math.max(0, Math.min(128, Math.round(bank)));
    const safeProgram = Math.max(0, Math.min(127, Math.round(program)));
    this.sf2SelectedPreset[slot] = {
      bank: safeBank,
      program: safeProgram,
      ...(name !== undefined ? { name } : {}),
    };

    const synth =
      slot === 'master'
        ? this.sf2Synths.master
        : this.sf2Synths[slot] ?? this.sf2Synths.master;
    if (!synth) return;

    if (slot === 'drums') {
      const isDrumBank = safeBank >= 128;
      this.applyChannelPresetOnSynth(synth, 9, isDrumBank, isDrumBank ? 0 : safeBank, safeProgram);
    } else if (slot === 'bass') {
      const isDrumBank = safeBank >= 128;
      this.applyChannelPresetOnSynth(synth, 0, isDrumBank, isDrumBank ? 0 : safeBank, safeProgram);
    } else if (slot === 'keys') {
      const isDrumBank = safeBank >= 128;
      this.applyChannelPresetOnSynth(synth, 1, isDrumBank, isDrumBank ? 0 : safeBank, safeProgram);
    } else {
      // master fallback slot
      if (safeBank >= 128) {
        this.applyChannelPresetOnSynth(synth, 9, true, 0, safeProgram);
      } else {
        this.applyChannelPresetOnSynth(synth, 1, false, safeBank, safeProgram);
      }
    }
  }

  /**
   * Clears any manual SF2 preset override for a track slot so Bass/Keys resume
   * following BassBoard/KeysBoard GM patch programs and Drums resumes standard kit B128:P000.
   */
  clearSlotPreset(slot: 'drums' | 'bass' | 'keys'): void {
    delete this.sf2SelectedPreset[slot];
    const synth = this.getSynthForTrack(slot);
    if (!synth) return;
    this.restoreDefaultTrackChannel(slot, synth);
  }

  /**
   * Triggers a brief audition sound for the given SF2 slot:
   * - drums: Kick + Snare + Closed Hat mini hit
   * - bass: root note C2 (MIDI 36)
   * - keys: Cmaj7 chord (MIDI 60, 64, 67, 71)
   * - master: C4 (MIDI 60)
   */
  async previewSlotSound(slot: Sf2Slot): Promise<void> {
    await this.ensureAudioReady();
    if (!this.ctx) return;

    const synth = this.sf2Synths[slot] ?? this.sf2Synths.master ?? null;
    const scheduleSynthNote = (ch: number, note: number, vel: number, delayMs: number, durMs: number) => {
      if (!synth) return;
      const onTimer = setTimeout(() => {
        synth.noteOn(ch, note, vel);
        this.activeTimeouts.delete(onTimer);
      }, delayMs);
      const offTimer = setTimeout(() => {
        synth.noteOff(ch, note);
        this.activeTimeouts.delete(offTimer);
      }, delayMs + durMs);
      this.activeTimeouts.add(onTimer);
      this.activeTimeouts.add(offTimer);
    };

    if (synth) {
      if (slot === 'drums') {
        scheduleSynthNote(9, DRUM_NOTE_MAP.kick, 108, 0, 140);
        scheduleSynthNote(9, DRUM_NOTE_MAP.hihatClosed, 82, 0, 90);
        scheduleSynthNote(9, DRUM_NOTE_MAP.snare, 102, 180, 160);
        scheduleSynthNote(9, DRUM_NOTE_MAP.hihatClosed, 78, 180, 90);
      } else if (slot === 'bass') {
        scheduleSynthNote(0, 36, 106, 0, 360);
      } else if (slot === 'keys') {
        [60, 64, 67, 71].forEach((n, idx) => scheduleSynthNote(1, n, 88, idx * 18, 480));
      } else {
        const sel = this.sf2SelectedPreset.master;
        if (sel && sel.bank >= 128) {
          scheduleSynthNote(9, DRUM_NOTE_MAP.kick, 108, 0, 160);
        } else {
          scheduleSynthNote(1, 60, 96, 0, 420);
        }
      }
      return;
    }

    // Zero-config fallback audition using built-in samples/synth
    const now = this.ctx.currentTime + 0.01;
    if (slot === 'drums') {
      this.triggerDrumSample('kick', now, 0.9);
      this.triggerDrumSample('hihatClosed', now, 0.65);
      this.triggerDrumSample('snare', now + 0.18, 0.82);
      this.triggerDrumSample('hihatClosed', now + 0.18, 0.6);
    } else if (slot === 'bass') {
      this.triggerBassVoice(36, now, 0.36, 0.85);
    } else if (slot === 'keys') {
      [60, 64, 67, 71].forEach((n, idx) =>
        this.triggerKeysVoice(n, now + idx * 0.018, 0.48, 0.7)
      );
    } else {
      this.triggerKeysVoice(60, now, 0.42, 0.78);
    }
  }

  /**
   * Triggers a single live audition note using the track's active SF2 slot
   * when loaded, or the built-in Web Audio sample/synth fallback.
   */
  async triggerLiveNote(
    track: 'keys' | 'bass' | 'drums',
    midiNote: number,
    velocity = 96,
    durationMs = 420
  ): Promise<void> {
    this.warmUpAudio();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (!this.ctx) return;

    const note = Math.max(0, Math.min(127, Math.round(midiNote)));
    const vel = Math.max(1, Math.min(127, Math.round(velocity)));
    const durMs = Math.max(40, Math.round(durationMs));
    const synth = this.getSynthForTrack(track);

    if (synth) {
      const ch = track === 'drums' ? 9 : track === 'bass' ? 0 : 1;
      synth.noteOn(ch, note, vel);
      const offTimer = setTimeout(() => {
        try {
          synth.noteOff(ch, note);
        } catch {
          // ignore
        }
        this.activeTimeouts.delete(offTimer);
      }, durMs);
      this.activeTimeouts.add(offTimer);
      return;
    }

    const now = this.ctx.currentTime;
    const normVel = vel / 127;
    if (track === 'drums') {
      const lane: DrumLane =
        note === 36
          ? 'kick'
          : note === 38
          ? 'snare'
          : note === 42
          ? 'hihatClosed'
          : note === 46 || note === 49
          ? 'hihatOpen'
          : 'perc';
      this.triggerDrumSample(lane, now, normVel, note);
    } else if (track === 'bass') {
      this.triggerBassVoice(note, now, durMs / 1000, normVel, true);
    } else {
      this.triggerKeysVoice(note, now, durMs / 1000, normVel, true);
    }
  }

  /**
   * Triggers a live chord voicing (with a subtle natural strum spread)
   * using the keys SF2 slot when loaded, or the built-in keys synth fallback.
   */
  async triggerLiveChord(
    midiNotes: number[],
    velocity = 90,
    durationMs = 680
  ): Promise<void> {
    if (!midiNotes.length) return;
    this.warmUpAudio();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (!this.ctx) return;

    const vel = Math.max(1, Math.min(127, Math.round(velocity)));
    const durMs = Math.max(80, Math.round(durationMs));
    const synth = this.getSynthForTrack('keys');

    if (synth) {
      midiNotes.forEach((rawNote, idx) => {
        const note = Math.max(0, Math.min(127, Math.round(rawNote)));
        const delayMs = idx * 14;
        const onTimer = setTimeout(() => {
          try {
            synth.noteOn(1, note, vel);
          } catch {
            // ignore
          }
          this.activeTimeouts.delete(onTimer);
        }, delayMs);
        const offTimer = setTimeout(() => {
          try {
            synth.noteOff(1, note);
          } catch {
            // ignore
          }
          this.activeTimeouts.delete(offTimer);
        }, delayMs + durMs);
        this.activeTimeouts.add(onTimer);
        this.activeTimeouts.add(offTimer);
      });
      return;
    }

    const now = this.ctx.currentTime;
    const normVel = (vel / 127) * 0.72;
    midiNotes.forEach((rawNote, idx) => {
      const note = Math.max(0, Math.min(127, Math.round(rawNote)));
      this.triggerKeysVoice(note, now + idx * 0.012, durMs / 1000, normVel, true);
    });
  }

  setSequenceConfig(config: SequenceConfig): void {
    this.sequenceConfig = config;
    this.customSequence = null;
    this.customBars = null;
    this.customTimeSig = null;
    this.customBpm = null;
    this.customHalfTime = null;
    this.sequence = buildPatternSequence(config);
    this.updateAudioLoopPlaybackRate();
  }

  setSongSequence(
    seq: GeneratedSequence,
    bars: number,
    timeSig: TimeSignature,
    bpm: number,
    halfTime: boolean
  ): void {
    this.customSequence = seq;
    this.customBars = bars;
    this.customTimeSig = timeSig;
    this.customBpm = bpm;
    this.customHalfTime = halfTime;
    this.sequence = seq;
    this.updateAudioLoopPlaybackRate();
  }

  async loadSoundFontBuffer(
    buffer: ArrayBuffer,
    _name: string,
    slot: Sf2Slot = 'master',
    initialPreset?: Sf2PresetSelection
  ): Promise<Sf2PresetOption[]> {
    await this.ensureAudioReady();
    if (!this.ctx || !this.fxInput) {
      throw new Error('AudioContext is not available for SF2 loading.');
    }

    if (!this.ctx.audioWorklet) {
      throw new Error('AudioWorklet is not supported in this browser.');
    }

    if (!this.workletLoaded) {
      await this.ctx.audioWorklet.addModule('/spessasynth_processor.min.js');
      this.workletLoaded = true;
    }

    const { WorkletSynthesizer } = await import('spessasynth_lib');

    this.disposeSynthSlot(slot);

    const synth = new WorkletSynthesizer(this.ctx) as unknown as Sf2SynthLike;
    try {
      synth.eventHandler?.addEvent?.('presetListChange', `mbs-presets-${slot}`, (list) => {
        const normalized = normalizeSf2Presets(list);
        this.emitPresetList(slot, normalized);
        if (this.sf2SelectedPreset[slot]) {
          const sel = this.sf2SelectedPreset[slot]!;
          this.setSlotPreset(slot, sel.bank, sel.program, sel.name);
        }
        if (slot === 'master') {
          (['drums', 'bass', 'keys'] as const).forEach((track) => {
            if (!this.sf2Synths[track] && this.sf2SelectedPreset[track]) {
              const sel = this.sf2SelectedPreset[track]!;
              this.setSlotPreset(track, sel.bank, sel.program, sel.name);
            }
          });
        }
      });
    } catch {
      // ignore if eventHandler unavailable
    }

    await synth.soundBankManager.addSoundBank(buffer.slice(0), `slot-${slot}`);
    await synth.isReady;

    const target = slot === 'master' ? this.fxInput : this.trackGains[slot] ?? this.fxInput;
    synth.connect(target);

    this.sf2Synths[slot] = synth;

    const presets = normalizeSf2Presets(synth.presetList);
    this.emitPresetList(slot, presets);

    if (initialPreset) {
      this.setSlotPreset(slot, initialPreset.bank, initialPreset.program, initialPreset.name);
    } else if (slot === 'drums' && presets.length > 0) {
      // If a custom drum SF2 has no Bank 128 presets, automatically unlock Bank 0
      const hasDrumBank = presets.some((p) => p.bank >= 128);
      const preferred = hasDrumBank
        ? presets.find((p) => p.bank >= 128)!
        : presets[0];
      this.setSlotPreset('drums', preferred.bank, preferred.program, preferred.name);
    } else {
      if (slot === 'master' || slot === 'bass') {
        synth.programChange(0, getBassPatchMeta(this.bassPatch).gmProgram);
      }
      if (slot === 'master' || slot === 'keys') {
        synth.programChange(1, getKeysPatchMeta(this.keysPatch).gmProgram);
      }
    }

    this.setMode('SF2');
    this.applyMixer();
    return presets;
  }

  async unloadSoundFont(slot?: Sf2Slot): Promise<void> {
    if (slot) {
      this.disposeSynthSlot(slot);
    } else {
      (['master', 'drums', 'bass', 'keys'] as Sf2Slot[]).forEach((s) =>
        this.disposeSynthSlot(s)
      );
    }
    this.setMode(this.hasAnySf2() ? 'SF2' : this.drumSamples ? 'SAMPLE' : 'SYNTH');
  }

  async loadAudioLoopBuffer(
    data: ArrayBuffer
  ): Promise<{ durationSec: number; waveformPeaks: number[] }> {
    await this.ensureAudioReady();
    if (!this.ctx) {
      throw new Error('AudioContext is not available for audio loop decoding.');
    }
    this.stopAudioLoop();
    const decoded = await this.ctx.decodeAudioData(data.slice(0));
    this.audioLoopBuffer = decoded;
    const waveformPeaks = computeWaveformPeaks(decoded, 96);
    if (this.playing) {
      this.startAudioLoopAt(this.ctx.currentTime + 0.02);
    }
    return {
      durationSec: decoded.duration,
      waveformPeaks,
    };
  }

  clearAudioLoop(): void {
    this.stopAudioLoop();
    this.audioLoopBuffer = null;
  }

  private stopAudioLoop(): void {
    if (this.audioLoopSource) {
      try {
        this.audioLoopSource.stop();
        this.audioLoopSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.audioLoopSource = null;
    }
  }

  private startAudioLoopAt(whenSec: number): void {
    this.stopAudioLoop();
    if (!this.ctx || !this.audioLoopBuffer || !this.audioLoopGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.audioLoopBuffer;
    src.loop = true;
    src.playbackRate.value = this.computeAudioLoopRate();
    src.connect(this.audioLoopGain);
    src.start(whenSec, 0);
    this.audioLoopSource = src;
  }

  async previewDrumHit(lane: DrumLane, velocity = 96): Promise<void> {
    await this.ensureAudioReady();
    if (!this.ctx) return;
    const velNorm = clamp(velocity, 1, 127) / 127;
    const synth = this.getSynthForTrack('drums');
    if (synth) {
      const note = DRUM_NOTE_MAP[lane];
      synth.noteOn(9, note, Math.round(velocity));
      const t = setTimeout(() => {
        synth.noteOff(9, note);
        this.activeTimeouts.delete(t);
      }, 140);
      this.activeTimeouts.add(t);
      return;
    }
    this.triggerDrumSample(lane, this.ctx.currentTime, velNorm);
  }

  private triggerClick(whenSec: number, accent: boolean): void {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = accent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(accent ? 1420 : 940, whenSec);
      osc.frequency.exponentialRampToValueAtTime(accent ? 680 : 480, whenSec + 0.032);
      gain.gain.setValueAtTime(accent ? 0.28 : 0.16, whenSec);
      gain.gain.exponentialRampToValueAtTime(0.001, whenSec + 0.045);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(whenSec);
      osc.stop(whenSec + 0.05);
    } catch {
      // Ignore oscillator scheduling errors in restricted contexts
    }
  }

  cancelCountIn(): void {
    if (this.countInTimer) {
      clearTimeout(this.countInTimer);
      this.countInTimer = null;
    }
    if (this.countInResolve) {
      const resolve = this.countInResolve;
      this.countInResolve = null;
      resolve(false);
    }
  }

  /**
   * Plays 1 bar of woodblock/click count-in (accented beat 1; 4 beats in 4/4, 6 beats in 6/8).
   * Resolves true if completed, false if cancelled via stop()/cancelCountIn().
   */
  async playCountIn(
    timeSig: TimeSignature,
    bpm: number,
    halfTime = false,
    onBeat?: (beat: number, totalBeats: number) => void
  ): Promise<boolean> {
    this.cancelCountIn();
    await this.ensureAudioReady();
    const effBpm = getEffectiveBpm(bpm, halfTime);
    const totalBeats = timeSig === '6/8' ? 6 : 4;
    const beatDurSec =
      timeSig === '6/8' ? 60 / effBpm / 2 : 60 / effBpm;
    const totalMs = totalBeats * beatDurSec * 1000;

    if (this.ctx) {
      const startSec = this.ctx.currentTime + 0.04;
      for (let i = 0; i < totalBeats; i++) {
        this.triggerClick(startSec + i * beatDurSec, i === 0);
      }
    }

    if (onBeat) onBeat(1, totalBeats);

    return new Promise<boolean>((resolve) => {
      this.countInResolve = resolve;
      const beatTimers: ReturnType<typeof setTimeout>[] = [];
      for (let i = 1; i < totalBeats; i++) {
        const bt = setTimeout(() => {
          if (this.countInResolve === resolve && onBeat) {
            onBeat(i + 1, totalBeats);
          }
          this.activeTimeouts.delete(bt);
        }, i * beatDurSec * 1000);
        beatTimers.push(bt);
        this.activeTimeouts.add(bt);
      }

      this.countInTimer = setTimeout(() => {
        for (const bt of beatTimers) {
          clearTimeout(bt);
          this.activeTimeouts.delete(bt);
        }
        this.countInTimer = null;
        if (this.countInResolve === resolve) {
          this.countInResolve = null;
          resolve(true);
        }
      }, totalMs);
    });
  }

  async play(): Promise<void> {
    await this.ensureAudioReady();
    if (this.playing) return;

    if (this.customSequence) {
      this.sequence = this.customSequence;
    } else if (this.sequenceConfig) {
      this.sequence = buildPatternSequence(this.sequenceConfig);
    }

    this.playing = true;
    this.lastScheduledMs = -1;
    this.lastUiStepKey = '';
    this.lastClickBeatKey = '';

    if (!this.ctx) {
      // Headless / test environment graceful fallback
      return;
    }

    this.loopStartTime = this.ctx.currentTime + 0.04;
    this.startAudioLoopAt(this.loopStartTime);
    this.schedulerTimer = setInterval(() => this.schedulerTick(), 25);
  }

  stop(): void {
    this.cancelCountIn();
    this.playing = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    for (const t of this.activeTimeouts) clearTimeout(t);
    this.activeTimeouts.clear();
    this.stopAllSynths();
    this.stopAudioLoop();
    this.lastScheduledMs = -1;
    this.lastUiStepKey = '';
    this.lastClickBeatKey = '';
  }

  rewind(): void {
    this.lastScheduledMs = -1;
    this.lastUiStepKey = '';
    this.lastClickBeatKey = '';
    if (this.ctx && this.playing) {
      this.loopStartTime = this.ctx.currentTime + 0.02;
      this.startAudioLoopAt(this.loopStartTime);
    }
    if (this.playing) {
      this.stopAllSynths();
    }
    for (const cb of this.stepListeners) cb(0, 0);
  }

  private schedulerTick(): void {
    if (!this.playing || !this.ctx || !this.sequence || this.sequence.totalMs <= 0) {
      return;
    }

    const totalMs = this.sequence.totalMs;
    const nowSec = this.ctx.currentTime;
    const elapsedMs = (nowSec - this.loopStartTime) * 1000;
    const lookaheadMs = 120;

    // Loop wrap
    if (elapsedMs >= totalMs) {
      const loops = Math.floor(elapsedMs / totalMs);
      this.loopStartTime += (loops * totalMs) / 1000;
      this.lastScheduledMs = -1;
      this.lastClickBeatKey = '';
    }

    const posMs = (nowSec - this.loopStartTime) * 1000;
    const windowEndMs = posMs + lookaheadMs;
    const activeBars = this.customBars ?? this.sequenceConfig?.bars ?? 4;
    const activeSig: TimeSignature =
      this.customTimeSig ?? this.sequenceConfig?.timeSig ?? '6/8';

    // Emit UI step playhead update
    if (posMs >= 0 && activeBars > 0) {
      const barMs = totalMs / activeBars;
      const bar = Math.floor(posMs / barMs) % activeBars;
      const stepMs = barMs / this.sequence.stepsPerBar;
      const step = Math.floor((posMs % barMs) / stepMs) % this.sequence.stepsPerBar;
      const key = `${bar}:${step}`;
      if (key !== this.lastUiStepKey) {
        this.lastUiStepKey = key;
        for (const cb of this.stepListeners) cb(bar, step);
      }
    }

    // Subtle live metronome click on main beats (never exported to .mid)
    if (this.metronomeEnabled && activeBars > 0) {
      const barMs = totalMs / activeBars;
      const beatsPerBar = activeSig === '6/8' ? 6 : 4;
      const beatMs = barMs / beatsPerBar;
      const firstBeat = Math.max(0, Math.floor((this.lastScheduledMs + 0.01) / beatMs));
      const lastBeat = Math.floor(windowEndMs / beatMs);
      for (let b = firstBeat; b <= lastBeat; b++) {
        const beatStartMs = b * beatMs;
        if (beatStartMs >= totalMs) continue;
        if (beatStartMs > this.lastScheduledMs && beatStartMs <= windowEndMs) {
          const clickKey = `b:${b}`;
          if (clickKey !== this.lastClickBeatKey) {
            this.lastClickBeatKey = clickKey;
            const whenSec = Math.max(nowSec, this.loopStartTime + beatStartMs / 1000);
            this.triggerClick(whenSec, b % beatsPerBar === 0);
          }
        }
      }
    }

    for (const ev of this.sequence.events) {
      if (ev.startMs > this.lastScheduledMs && ev.startMs <= windowEndMs) {
        const whenSec = Math.max(nowSec, this.loopStartTime + ev.startMs / 1000);
        this.triggerEvent(ev, whenSec);
      }
    }

    this.lastScheduledMs = windowEndMs;
  }

  private triggerEvent(ev: ScheduledNoteEvent, whenSec: number): void {
    if (!this.ctx) return;

    const synth = this.getSynthForTrack(ev.track);
    if (synth) {
      const delayMs = Math.max(0, (whenSec - this.ctx.currentTime) * 1000);
      const durMs = Math.max(40, ev.durationMs);
      const onTimer = setTimeout(() => {
        synth.noteOn(ev.channel, ev.midiNote, ev.velocity);
        this.activeTimeouts.delete(onTimer);
      }, delayMs);
      const offTimer = setTimeout(() => {
        synth.noteOff(ev.channel, ev.midiNote);
        this.activeTimeouts.delete(offTimer);
      }, delayMs + durMs);
      this.activeTimeouts.add(onTimer);
      this.activeTimeouts.add(offTimer);
      return;
    }

    const velNorm = clamp(ev.velocity, 1, 127) / 127;
    if (ev.track === 'drums') {
      this.triggerDrumSample(ev.role as DrumLane, whenSec, velNorm, ev.midiNote);
    } else if (ev.track === 'bass') {
      this.triggerBassVoice(ev.midiNote, whenSec, ev.durationMs / 1000, velNorm);
    } else {
      this.triggerKeysVoice(ev.midiNote, whenSec, ev.durationMs / 1000, velNorm);
    }
  }

  private resolveDrumSampleKey(lane: DrumLane, midiNote?: number): DrumSampleKey {
    if (midiNote === 47) return 'tomMid';
    if (midiNote === 45) return 'tomLow';
    if (midiNote === 49) return 'crash';
    return lane;
  }

  private triggerDrumSample(
    lane: DrumLane,
    whenSec: number,
    velNorm: number,
    midiNote?: number
  ): void {
    if (!this.ctx || !this.trackGains.drums) return;

    const sampleKey = this.resolveDrumSampleKey(lane, midiNote);
    if (this.drumSamples?.[sampleKey]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.drumSamples[sampleKey];
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(velNorm * (sampleKey === 'kick' ? 0.95 : 0.72), whenSec);
      src.connect(g);
      g.connect(this.trackGains.drums);
      src.start(whenSec);
      return;
    }

    // Pure synth fallback
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = lane === 'kick' ? 'sine' : 'triangle';
    const f = lane === 'kick' ? 110 : lane === 'snare' ? 220 : 1200;
    osc.frequency.setValueAtTime(f, whenSec);
    if (lane === 'kick') {
      osc.frequency.exponentialRampToValueAtTime(42, whenSec + 0.14);
    }
    g.gain.setValueAtTime(velNorm * 0.5, whenSec);
    g.gain.exponentialRampToValueAtTime(0.001, whenSec + 0.16);
    osc.connect(g);
    g.connect(this.trackGains.drums);
    osc.start(whenSec);
    osc.stop(whenSec + 0.18);
  }

  private triggerBassVoice(
    midiNote: number,
    whenSec: number,
    durationSec: number,
    velNorm: number,
    fastAttack = false
  ): void {
    if (!this.ctx || !this.trackGains.bass) return;
    const freq = midiToFreq(midiNote);
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    filter.type = 'lowpass';
    if (this.bassPatch === 'analog-sub') {
      osc.type = 'sine';
      filter.frequency.setValueAtTime(280, whenSec);
    } else if (this.bassPatch === 'indie-pick') {
      osc.type = 'sawtooth';
      filter.frequency.setValueAtTime(1100, whenSec);
      filter.frequency.exponentialRampToValueAtTime(340, whenSec + 0.18);
    } else if (this.bassPatch === 'upright-bass') {
      osc.type = 'triangle';
      filter.frequency.setValueAtTime(520, whenSec);
      filter.frequency.exponentialRampToValueAtTime(220, whenSec + 0.25);
    } else {
      // finger-bass
      osc.type = 'triangle';
      filter.frequency.setValueAtTime(760, whenSec);
      filter.frequency.exponentialRampToValueAtTime(260, whenSec + 0.22);
    }

    osc.frequency.setValueAtTime(freq, whenSec);
    const dur = Math.max(0.09, durationSec);
    const attack = fastAttack ? 0.003 : 0.008;
    gain.gain.setValueAtTime(0.0001, whenSec);
    gain.gain.linearRampToValueAtTime(velNorm * 0.58, whenSec + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, whenSec + dur + 0.08);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.trackGains.bass);
    osc.start(whenSec);
    osc.stop(whenSec + dur + 0.12);
  }

  private triggerKeysVoice(
    midiNote: number,
    whenSec: number,
    durationSec: number,
    velNorm: number,
    fastAttack = false
  ): void {
    if (!this.ctx || !this.trackGains.keys) return;
    const freq = midiToFreq(midiNote);
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    filter.type = 'lowpass';

    let attack = 0.015;
    let release = 0.25;
    let peak = velNorm * 0.2;

    switch (this.keysPatch) {
      case 'dream-pad':
        osc.type = 'sawtooth';
        filter.frequency.setValueAtTime(1400, whenSec);
        attack = 0.12;
        release = 0.55;
        peak = velNorm * 0.11;
        break;
      case 'rhodes-ep':
        osc.type = 'sine';
        filter.frequency.setValueAtTime(2400, whenSec);
        attack = 0.01;
        release = 0.35;
        peak = velNorm * 0.24;
        break;
      case 'grand-piano':
        osc.type = 'triangle';
        filter.frequency.setValueAtTime(3200, whenSec);
        filter.frequency.exponentialRampToValueAtTime(1100, whenSec + durationSec);
        attack = 0.006;
        release = 0.3;
        peak = velNorm * 0.22;
        break;
      case 'clean-guitar':
        osc.type = 'triangle';
        filter.frequency.setValueAtTime(2800, whenSec);
        filter.frequency.exponentialRampToValueAtTime(950, whenSec + durationSec * 0.8);
        attack = 0.004;
        release = 0.24;
        peak = velNorm * 0.22;
        break;
      case 'jazz-guitar':
        osc.type = 'sine';
        filter.frequency.setValueAtTime(1500, whenSec);
        attack = 0.008;
        release = 0.28;
        peak = velNorm * 0.24;
        break;
      case 'tape-organ':
        osc.type = 'square';
        filter.frequency.setValueAtTime(1250, whenSec);
        attack = 0.012;
        release = 0.15;
        peak = velNorm * 0.09;
        break;
    }

    if (fastAttack) {
      attack = 0.003;
    }

    const dur = Math.max(0.1, durationSec);
    osc.frequency.setValueAtTime(freq, whenSec);
    gain.gain.setValueAtTime(0.0001, whenSec);
    gain.gain.linearRampToValueAtTime(peak, whenSec + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, whenSec + dur + release);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.trackGains.keys);
    osc.start(whenSec);
    osc.stop(whenSec + dur + release + 0.05);
  }
}
