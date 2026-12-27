import { useRef, type CSSProperties } from 'react';
import {
  AudioLines,
  AudioWaveform,
  BookmarkPlus,
  Download,
  Drum,
  Minus,
  Piano,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BASS_PATCHES,
  BassPatchId,
  KEYS_PATCHES,
  KeysPatchId,
  TimeSignature,
} from '../data/styleDna';
import type {
  GeneratedSequence,
  ScheduledNoteEvent,
  TrackId,
  TrackMixerState,
} from '../midi/patternEngine';
import type { AudioLoopMixerState, EngineMode } from '../audio/soundEngine';
import type { AudioLoopMetadata } from '../storage/audioLoopStore';

interface TrackTimelineProps {
  timeSig: TimeSignature;
  bars: 4 | 8 | 16;
  chords: string[];
  sequence: GeneratedSequence;
  mixer: Record<TrackId, TrackMixerState>;
  bassPatch: BassPatchId;
  keysPatch: KeysPatchId;
  selectedTrack: TrackId;
  currentBar: number;
  currentStep: number;
  isPlaying: boolean;
  autoFill: boolean;
  humanize: number;
  engineMode: EngineMode;
  audioLoopMeta: AudioLoopMetadata | null;
  audioLoopMixer: AudioLoopMixerState;
  audioLoopLoading: boolean;
  onSelectTrack: (track: TrackId) => void;
  onEditChordBar?: (barIndex: number) => void;
  onChangeTrackMixer: (track: TrackId, patch: Partial<TrackMixerState>) => void;
  onChangeBassPatch: (patch: BassPatchId) => void;
  onChangeKeysPatch: (patch: KeysPatchId) => void;
  onSaveStem: (track: TrackId) => void;
  onExportTrackMidi: (track: TrackId) => void;
  onLoadAudioLoopFile: (file: File) => void;
  onClearAudioLoop: () => void;
  onChangeAudioLoopMixer: (patch: Partial<AudioLoopMixerState>) => void;
}

interface TrackVisualMeta {
  id: TrackId;
  name: string;
  channel: string;
  accent: string;
  regionBg: string;
  regionBorder: string;
  regionActiveBorder: string;
  badgeClass: string;
  icon: typeof Drum;
}

const TRACK_META: TrackVisualMeta[] = [
  {
    id: 'drums',
    name: 'Drums',
    channel: 'CH 10',
    accent: '#F59E0B',
    regionBg: 'rgba(245, 158, 11, 0.16)',
    regionBorder: 'rgba(245, 158, 11, 0.38)',
    regionActiveBorder: 'rgba(245, 158, 11, 0.9)',
    badgeClass: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40',
    icon: Drum,
  },
  {
    id: 'bass',
    name: 'Bass',
    channel: 'CH 01',
    accent: '#38BDF8',
    regionBg: 'rgba(56, 189, 248, 0.16)',
    regionBorder: 'rgba(56, 189, 248, 0.38)',
    regionActiveBorder: 'rgba(56, 189, 248, 0.9)',
    badgeClass: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/40',
    icon: AudioWaveform,
  },
  {
    id: 'keys',
    name: 'Piano / Keys',
    channel: 'CH 02',
    accent: '#A855F7',
    regionBg: 'rgba(168, 85, 247, 0.16)',
    regionBorder: 'rgba(168, 85, 247, 0.38)',
    regionActiveBorder: 'rgba(168, 85, 247, 0.9)',
    badgeClass: 'bg-[#A855F7]/15 text-[#D8B4FE] border-[#A855F7]/40',
    icon: Piano,
  },
];

function getDrumRowY(ev: ScheduledNoteEvent): number {
  if (ev.midiNote === 49) return 10; // crash
  if (ev.role === 'hihatOpen' || ev.role === 'hihatClosed') return 18;
  if (ev.midiNote === 47) return 32; // mid tom
  if (ev.midiNote === 45) return 44; // low tom
  if (ev.role === 'perc') return 36;
  if (ev.role === 'snare') return 56;
  return 80; // kick
}

function RegionMiniPreview({
  events,
  track,
  barIndex,
  ticksPerBar,
  accent,
}: {
  events: ScheduledNoteEvent[];
  track: TrackId;
  barIndex: number;
  ticksPerBar: number;
  accent: string;
}) {
  const barStart = barIndex * ticksPerBar;

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      {/* Subtle beat grid guide lines */}
      <line x1="25" y1="0" x2="25" y2="100" stroke="rgba(255,255,255,0.06)" strokeWidth="0.6" />
      <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.10)" strokeWidth="0.8" />
      <line x1="75" y1="0" x2="75" y2="100" stroke="rgba(255,255,255,0.06)" strokeWidth="0.6" />

      {events.map((ev, i) => {
        const relStart = ((ev.startTick - barStart) / ticksPerBar) * 100;
        const x = Math.max(0, Math.min(98, relStart));
        const rawW = (ev.durationTicks / ticksPerBar) * 100;

        if (track === 'drums') {
          const y = getDrumRowY(ev);
          const h = ev.isGhost ? 7 : ev.isFill ? 11 : 10;
          const w = Math.max(2.6, Math.min(7, rawW));
          const opacity = ev.isGhost ? 0.5 : Math.max(0.45, ev.velocity / 127);
          const fill = ev.isFill ? '#FEF08A' : accent;
          return (
            <rect
              key={`${ev.startTick}-${ev.midiNote}-${i}`}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={1.5}
              fill={fill}
              opacity={opacity}
            />
          );
        }

        if (track === 'bass') {
          const normPitch = Math.max(0, Math.min(1, (ev.midiNote - 28) / 30));
          const y = 84 - normPitch * 68;
          const w = Math.max(3.5, Math.min(98 - x, rawW));
          const opacity = ev.isPassing ? 0.45 : Math.max(0.5, ev.velocity / 127);
          return (
            <rect
              key={`${ev.startTick}-${ev.midiNote}-${i}`}
              x={x}
              y={y}
              width={w}
              height={11}
              rx={2}
              fill={ev.isPassing ? '#BAE6FD' : accent}
              opacity={opacity}
            />
          );
        }

        // keys / guitar
        const normPitch = Math.max(0, Math.min(1, (ev.midiNote - 48) / 32));
        const y = 86 - normPitch * 70;
        const w = Math.max(3.2, Math.min(98 - x, rawW));
        return (
          <rect
            key={`${ev.startTick}-${ev.midiNote}-${i}`}
            x={x}
            y={y}
            width={w}
            height={7.5}
            rx={1.5}
            fill={accent}
            opacity={Math.max(0.42, ev.velocity / 127)}
          />
        );
      })}
    </svg>
  );
}

function AudioWaveformPreview({
  peaks,
  accent,
}: {
  peaks: number[];
  accent: string;
}) {
  const safePeaks = peaks.length > 0 ? peaks : [];
  const count = safePeaks.length || 1;
  const barW = 100 / count;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(20,184,166,0.28)" strokeWidth="0.6" />
      {safePeaks.map((p, idx) => {
        const amp = Math.max(4, Math.min(44, p * 44));
        return (
          <rect
            key={idx}
            x={idx * barW + barW * 0.14}
            y={50 - amp}
            width={Math.max(0.45, barW * 0.72)}
            height={amp * 2}
            rx={0.5}
            fill={accent}
            opacity={0.45 + p * 0.5}
          />
        );
      })}
    </svg>
  );
}

export function TrackTimeline({
  timeSig,
  bars,
  chords,
  sequence,
  mixer,
  bassPatch,
  keysPatch,
  selectedTrack,
  currentBar,
  currentStep,
  isPlaying,
  autoFill,
  humanize,
  engineMode,
  audioLoopMeta,
  audioLoopMixer,
  audioLoopLoading,
  onSelectTrack,
  onEditChordBar,
  onChangeTrackMixer,
  onChangeBassPatch,
  onChangeKeysPatch,
  onSaveStem,
  onExportTrackMidi,
  onLoadAudioLoopFile,
  onClearAudioLoop,
  onChangeAudioLoopMixer,
}: TrackTimelineProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const stepsPerBar = sequence.stepsPerBar;
  const totalSteps = bars * stepsPerBar;
  const playheadPct =
    totalSteps > 0
      ? Math.max(0, Math.min(100, ((currentBar * stepsPerBar + currentStep) / totalSteps) * 100))
      : 0;

  const eventsByTrackBar: Record<TrackId, ScheduledNoteEvent[][]> = {
    drums: Array.from({ length: bars }, () => []),
    bass: Array.from({ length: bars }, () => []),
    keys: Array.from({ length: bars }, () => []),
  };
  for (const ev of sequence.events) {
    if (ev.barIndex >= 0 && ev.barIndex < bars) {
      eventsByTrackBar[ev.track][ev.barIndex].push(ev);
    }
  }

  const barIndices = Array.from({ length: bars }, (_, i) => i);
  const laneMinWidthClass =
    bars === 4 ? 'w-full' : bars === 8 ? 'min-w-[880px]' : 'min-w-[1680px]';

  return (
    <section
      aria-label="4-track MIDI and audio timeline"
      className="relative z-10 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#1C1C1E]"
    >
      <div className="flex w-full min-w-0">
        {/* Sticky Left Track Headers */}
        <div className="w-[244px] shrink-0 border-r border-white/[0.09] bg-[#232326] sm:w-[272px] lg:w-[292px]">
          {/* Header corner spacer aligned to bar ruler */}
          <div className="flex h-8 items-center justify-between border-b border-white/[0.09] bg-[#1C1C1E] px-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
              Tracks
            </span>
            <span className="font-lcd text-[10px] text-[#A1A1AA]">
              {timeSig} · {bars} BARS
            </span>
          </div>

          {TRACK_META.map((meta) => {
            const Icon = meta.icon;
            const state = mixer[meta.id];
            const isSelected = selectedTrack === meta.id;

            return (
              <div
                key={meta.id}
                data-testid={`track-row-${meta.id}`}
                style={{
                  borderLeftWidth: 3,
                  borderLeftColor: isSelected ? meta.accent : 'transparent',
                }}
                className={`flex min-h-[118px] flex-col justify-between gap-1 border-b border-white/[0.09] px-2.5 py-2 last:border-b-0 transition ${
                  isSelected ? 'bg-[#2A2A2E]' : 'bg-[#232326]'
                }`}
              >
                {/* Track Identity + Patch Selector */}
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectTrack(meta.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${meta.accent}22`, color: meta.accent }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-xs font-bold text-[#F8FAFC]">
                        {meta.name}
                      </div>
                      <span
                        className={`font-lcd inline-block rounded border px-1 py-0 text-[9px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.channel}
                      </span>
                    </div>
                  </button>

                  {meta.id === 'drums' ? (
                    <span className="font-lcd shrink-0 rounded-lg border border-white/[0.09] bg-[#111214] px-2 py-1 text-[10px] text-[#FBBF24]">
                      {engineMode === 'SF2' ? 'SF2 Kit' : 'Kit'}
                    </span>
                  ) : meta.id === 'bass' ? (
                    <select
                      aria-label="Bass instrument patch"
                      value={bassPatch}
                      onChange={(e) => onChangeBassPatch(e.target.value as BassPatchId)}
                      className="max-w-[106px] cursor-pointer truncate rounded-lg border border-white/[0.09] bg-[#111214] px-1.5 py-1 text-[11px] font-medium text-[#7DD3FC] focus:outline-none"
                    >
                      {BASS_PATCHES.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#1C1C1E] text-[#F8FAFC]">
                          {p.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Keys or guitar instrument patch"
                      value={keysPatch}
                      onChange={(e) => onChangeKeysPatch(e.target.value as KeysPatchId)}
                      className="max-w-[106px] cursor-pointer truncate rounded-lg border border-white/[0.09] bg-[#111214] px-1.5 py-1 text-[11px] font-medium text-[#D8B4FE] focus:outline-none"
                    >
                      {KEYS_PATCHES.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#1C1C1E] text-[#F8FAFC]">
                          {p.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Controls: M, S, Save Stem, ↓ MID (>= 44px touch targets) */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Mute ${meta.name}`}
                    aria-pressed={state.muted}
                    onClick={() => onChangeTrackMixer(meta.id, { muted: !state.muted })}
                    className={`font-lcd flex min-h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition ${
                      state.muted
                        ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                        : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    aria-label={`Solo ${meta.name}`}
                    aria-pressed={state.solo}
                    onClick={() => onChangeTrackMixer(meta.id, { solo: !state.solo })}
                    className={`font-lcd flex min-h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition ${
                      state.solo
                        ? 'border-[#22C55E]/70 bg-[#22C55E]/20 text-[#22C55E]'
                        : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    S
                  </button>
                  <button
                    type="button"
                    data-testid={`save-stem-${meta.id}-btn`}
                    aria-label={`Save ${meta.name} stem`}
                    onClick={() => onSaveStem(meta.id)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-white/[0.09] bg-[#111214] px-1.5 text-[11px] font-semibold text-[#E4E4E7] transition hover:border-white/25 hover:text-white active:scale-95"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Save</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`export-${meta.id}-mid-btn`}
                    aria-label={`Export ${meta.name} MIDI stem`}
                    onClick={() => onExportTrackMidi(meta.id)}
                    className="font-lcd flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-bold transition active:scale-95"
                    style={{
                      borderColor: `${meta.accent}66`,
                      backgroundColor: `${meta.accent}1A`,
                      color: meta.accent,
                    }}
                  >
                    <Download className="h-3 w-3 shrink-0" />
                    <span>MID</span>
                  </button>
                </div>

                {/* Mini Volume Slider */}
                <div className="flex items-center gap-2 px-0.5">
                  <input
                    type="range"
                    aria-label={`${meta.name} volume`}
                    min={0}
                    max={100}
                    value={state.volume}
                    onChange={(e) =>
                      onChangeTrackMixer(meta.id, { volume: Number(e.target.value) })
                    }
                    className="track-vol-slider flex-1"
                    style={{ '--slider-accent': meta.accent } as CSSProperties}
                  />
                  <span className="font-lcd w-8 text-right text-[10px] font-semibold text-[#A1A1AA]">
                    {state.volume}%
                  </span>
                </div>
              </div>
            );
          })}

          {/* 4th Track Header: Live Audio Loop (.WAV / .MP3 / .M4A) */}
          <div
            data-testid="track-row-audio"
            style={{
              borderLeftWidth: 3,
              borderLeftColor: audioLoopMeta ? '#14B8A6' : 'transparent',
            }}
            className="flex min-h-[128px] flex-col justify-between gap-1 border-t border-white/[0.09] bg-[#232326] px-2.5 py-2"
          >
            {/* Identity + AUDIO badge */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#14B8A6]/20 text-[#2DD4BF]">
                  <AudioLines className="h-4 w-4" />
                </span>
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-xs font-bold text-[#F8FAFC]">
                    Audio Loop
                  </div>
                  <span className="font-lcd inline-block rounded border border-[#14B8A6]/40 bg-[#14B8A6]/15 px-1 py-0 text-[9px] font-semibold text-[#2DD4BF]">
                    AUDIO
                  </span>
                </div>
              </div>

              {/* Match BPM toggle */}
              <button
                type="button"
                data-testid="audio-sync-toggle"
                aria-pressed={audioLoopMixer.syncBpm}
                onClick={() =>
                  onChangeAudioLoopMixer({ syncBpm: !audioLoopMixer.syncBpm })
                }
                className={`font-lcd shrink-0 rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition ${
                  audioLoopMixer.syncBpm
                    ? 'border-[#14B8A6]/60 bg-[#14B8A6]/15 text-[#2DD4BF]'
                    : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA]'
                }`}
              >
                {audioLoopMixer.syncBpm ? 'Sync' : 'Orig'}
              </button>
            </div>

            {/* Controls: M, S, Load .wav, Clear */}
            <div className="flex items-center gap-1">
              <input
                ref={audioInputRef}
                type="file"
                accept=".wav,.mp3,.m4a,audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onLoadAudioLoopFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                aria-label="Mute Audio Loop"
                aria-pressed={audioLoopMixer.muted}
                onClick={() => onChangeAudioLoopMixer({ muted: !audioLoopMixer.muted })}
                className={`font-lcd flex min-h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition ${
                  audioLoopMixer.muted
                    ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                    : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA] hover:text-white'
                }`}
              >
                M
              </button>
              <button
                type="button"
                aria-label="Solo Audio Loop"
                aria-pressed={audioLoopMixer.solo}
                onClick={() => onChangeAudioLoopMixer({ solo: !audioLoopMixer.solo })}
                className={`font-lcd flex min-h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition ${
                  audioLoopMixer.solo
                    ? 'border-[#22C55E]/70 bg-[#22C55E]/20 text-[#22C55E]'
                    : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA] hover:text-white'
                }`}
              >
                S
              </button>
              <button
                type="button"
                data-testid="load-audio-loop-btn"
                disabled={audioLoopLoading}
                onClick={() => audioInputRef.current?.click()}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#14B8A6]/60 bg-[#14B8A6]/15 px-1.5 text-[11px] font-semibold text-[#2DD4BF] transition hover:bg-[#14B8A6]/25 active:scale-95 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span>{audioLoopLoading ? 'Load…' : 'Load .wav'}</span>
              </button>
              {audioLoopMeta && (
                <button
                  type="button"
                  data-testid="clear-audio-loop-btn"
                  aria-label="Clear audio loop"
                  onClick={onClearAudioLoop}
                  className="flex min-h-[44px] w-[40px] shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-[#111214] text-rose-300 transition hover:border-rose-500/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Volume + Source BPM stepper */}
            <div className="flex items-center gap-2 px-0.5">
              <input
                type="range"
                aria-label="Audio Loop volume"
                min={0}
                max={100}
                value={audioLoopMixer.volume}
                onChange={(e) =>
                  onChangeAudioLoopMixer({ volume: Number(e.target.value) })
                }
                className="track-vol-slider flex-1"
                style={{ '--slider-accent': '#14B8A6' } as CSSProperties}
              />
              <div className="inline-flex shrink-0 items-center rounded-md border border-white/[0.09] bg-[#111214]">
                <button
                  type="button"
                  aria-label="Decrease loop source BPM"
                  onClick={() =>
                    onChangeAudioLoopMixer({
                      sourceBpm: Math.max(40, audioLoopMixer.sourceBpm - 1),
                    })
                  }
                  className="flex h-6 w-5 items-center justify-center text-[#A1A1AA] hover:text-white"
                >
                  <Minus className="h-2.5 w-2.5" />
                </button>
                <span
                  data-testid="audio-source-bpm"
                  className="font-lcd min-w-[26px] text-center text-[10px] font-bold text-[#2DD4BF]"
                >
                  {audioLoopMixer.sourceBpm}
                </span>
                <button
                  type="button"
                  aria-label="Increase loop source BPM"
                  onClick={() =>
                    onChangeAudioLoopMixer({
                      sourceBpm: Math.min(200, audioLoopMixer.sourceBpm + 1),
                    })
                  }
                  className="flex h-6 w-5 items-center justify-center text-[#A1A1AA] hover:text-white"
                >
                  <Plus className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Right Bar Region Lanes */}
        <div className="studio-scroll min-w-0 flex-1 overflow-x-auto bg-[#111214]">
          <div className={`relative ${laneMinWidthClass}`}>
            {/* Bar Ruler */}
            <div
              className="grid h-8 border-b border-white/[0.09] bg-[#1C1C1E]"
              style={{ gridTemplateColumns: `repeat(${bars}, minmax(0, 1fr))` }}
            >
              {barIndices.map((barIdx) => {
                const isActiveBar = isPlaying && currentBar === barIdx;
                const isFillBar = (barIdx + 1) % 4 === 0 && autoFill && humanize > 0;
                return (
                  <div
                    key={`ruler-bar-${barIdx}`}
                    className={`font-lcd flex items-center justify-between border-r border-white/[0.07] px-2 text-[11px] font-bold last:border-r-0 ${
                      isActiveBar ? 'bg-[#22C55E]/15 text-[#22C55E]' : 'text-[#A1A1AA]'
                    }`}
                  >
                    <span>Bar {barIdx + 1}</span>
                    {isFillBar && (
                      <span className="rounded bg-[#F59E0B]/20 px-1 py-0 text-[9px] font-bold text-[#FBBF24]">
                        FILL
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Track Region Rows */}
            {TRACK_META.map((meta) => {
              const isSelected = selectedTrack === meta.id;
              const isMuted = mixer[meta.id].muted;

              return (
                <div
                  key={`lane-${meta.id}`}
                  className="grid min-h-[118px] items-stretch border-b border-white/[0.09] p-1.5 last:border-b-0"
                  style={{
                    gridTemplateColumns: `repeat(${bars}, minmax(0, 1fr))`,
                    gap: '6px',
                  }}
                >
                  {barIndices.map((barIdx) => {
                    const chordSymbol = chords[barIdx % Math.max(1, chords.length)] ?? 'Imaj7';
                    const isFillBar = meta.id === 'drums' && (barIdx + 1) % 4 === 0 && autoFill && humanize > 0;
                    const barEvents = eventsByTrackBar[meta.id][barIdx];
                    const isCurrentBar = isPlaying && currentBar === barIdx;

                    return (
                      <button
                        key={`${meta.id}-bar-${barIdx}`}
                        type="button"
                        aria-label={`${meta.name} Bar ${barIdx + 1}${meta.id !== 'drums' ? ` ${chordSymbol}` : ''}`}
                        onClick={() => {
                          if (meta.id !== 'drums' && onEditChordBar) {
                            onEditChordBar(barIdx);
                          } else {
                            onSelectTrack(meta.id);
                          }
                        }}
                        style={{
                          backgroundColor: meta.regionBg,
                          borderColor: isSelected || isCurrentBar
                            ? meta.regionActiveBorder
                            : meta.regionBorder,
                        }}
                        className={`relative flex min-h-[104px] flex-col overflow-hidden rounded-xl border text-left transition hover:brightness-110 active:scale-[0.99] ${
                          isMuted ? 'opacity-45' : 'opacity-100'
                        }`}
                      >
                        {/* Region Header Strip */}
                        <div
                          className="flex items-center justify-between gap-1 px-2 py-1"
                          style={{ backgroundColor: `${meta.accent}24` }}
                        >
                          <span
                            className="font-lcd truncate text-[10px] font-bold"
                            style={{ color: meta.accent }}
                          >
                            {meta.id === 'drums'
                              ? `BAR ${barIdx + 1} · ${barEvents.length} hits`
                              : chordSymbol}
                          </span>
                          {isFillBar && (
                            <span
                              data-testid={barIdx === 3 ? 'bar4-fill-badge' : undefined}
                              className="font-lcd shrink-0 rounded bg-[#F59E0B] px-1 py-0 text-[9px] font-bold text-[#111214]"
                            >
                              FILL
                            </span>
                          )}
                        </div>

                        {/* Mini MIDI Hit/Note Preview */}
                        <div className="min-h-0 flex-1 px-1.5 py-1">
                          <RegionMiniPreview
                            events={barEvents}
                            track={meta.id}
                            barIndex={barIdx}
                            ticksPerBar={sequence.ticksPerBar}
                            accent={meta.accent}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* 4th Track Lane: Live Audio Loop Waveform / Drop Prompt */}
            <div className="min-h-[128px] border-t border-white/[0.09] p-1.5">
              {audioLoopMeta ? (
                <div
                  data-testid="audio-loop-region"
                  className={`relative flex h-full min-h-[114px] flex-col overflow-hidden rounded-xl border border-[#14B8A6]/45 bg-[#14B8A6]/12 transition ${
                    audioLoopMixer.muted ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 bg-[#14B8A6]/20 px-2.5 py-1">
                    <span
                      data-testid="audio-loop-name"
                      className="font-lcd truncate text-[10px] font-bold text-[#2DD4BF]"
                    >
                      {audioLoopMeta.name}
                    </span>
                    <span className="font-lcd shrink-0 text-[10px] text-[#99F6E4]">
                      {audioLoopMeta.durationSec
                        ? `${audioLoopMeta.durationSec.toFixed(1)}s · `
                        : ''}
                      {audioLoopMixer.sourceBpm} BPM
                      {audioLoopMixer.syncBpm ? ' (SYNC)' : ''}
                    </span>
                  </div>
                  <div className="min-h-0 flex-1 px-2 py-1">
                    <AudioWaveformPreview
                      peaks={audioLoopMeta.waveformPeaks ?? []}
                      accent="#14B8A6"
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="flex h-full min-h-[114px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#14B8A6]/40 bg-[#14B8A6]/[0.04] px-3 text-center transition hover:border-[#14B8A6]/70 hover:bg-[#14B8A6]/[0.08]"
                >
                  <span className="text-xs font-semibold text-[#2DD4BF]">
                    Load .wav acoustic drum loop
                  </span>
                  <span className="font-lcd text-[10px] text-[#A1A1AA]">
                    Supports .wav / .mp3 / .m4a · Saved in IndexedDB · Excluded from .MID
                  </span>
                </button>
              )}
            </div>

            {/* Live Vertical Playhead */}
            <div
              data-testid="timeline-playhead"
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-[#22C55E] shadow-[0_0_10px_rgba(34,197,94,0.85)] transition-[left] duration-75"
              style={{ left: `${playheadPct}%` }}
            >
              <span className="absolute -top-0.5 -left-[5px] h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-[#22C55E]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
