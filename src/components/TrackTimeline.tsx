import { useRef, type CSSProperties } from 'react';
import {
  AudioLines,
  AudioWaveform,
  Download,
  Drum,
  Piano,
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
  onChangeBassPatch?: (patch: BassPatchId) => void;
  onChangeKeysPatch?: (patch: KeysPatchId) => void;
  onSaveStem?: (track: TrackId) => void;
  onExportTrackMidi: (track: TrackId) => void;
  onLoadAudioLoopFile: (file: File) => void;
  onClearAudioLoop: () => void;
  onChangeAudioLoopMixer: (patch: Partial<AudioLoopMixerState>) => void;
}

interface TrackVisualMeta {
  id: TrackId;
  name: string;
  accent: string;
  regionBg: string;
  regionBorder: string;
  regionActiveBorder: string;
  icon: typeof Drum;
}

const TRACK_META: TrackVisualMeta[] = [
  {
    id: 'drums',
    name: 'Drums',
    accent: '#D9912A',
    regionBg: 'rgba(217, 145, 42, 0.14)',
    regionBorder: 'rgba(217, 145, 42, 0.34)',
    regionActiveBorder: 'rgba(217, 145, 42, 0.88)',
    icon: Drum,
  },
  {
    id: 'bass',
    name: 'Bass',
    accent: '#3B9EDB',
    regionBg: 'rgba(59, 158, 219, 0.14)',
    regionBorder: 'rgba(59, 158, 219, 0.34)',
    regionActiveBorder: 'rgba(59, 158, 219, 0.88)',
    icon: AudioWaveform,
  },
  {
    id: 'keys',
    name: 'Piano / Keys',
    accent: '#9D6FE8',
    regionBg: 'rgba(157, 111, 232, 0.14)',
    regionBorder: 'rgba(157, 111, 232, 0.34)',
    regionActiveBorder: 'rgba(157, 111, 232, 0.88)',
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
      <line x1="25" y1="0" x2="25" y2="100" stroke="rgba(255,255,255,0.05)" strokeWidth="0.6" />
      <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.09)" strokeWidth="0.8" />
      <line x1="75" y1="0" x2="75" y2="100" stroke="rgba(255,255,255,0.05)" strokeWidth="0.6" />

      {events.map((ev, i) => {
        const relStart = ((ev.startTick - barStart) / ticksPerBar) * 100;
        const x = Math.max(0, Math.min(98, relStart));
        const rawW = (ev.durationTicks / ticksPerBar) * 100;

        if (track === 'drums') {
          const y = getDrumRowY(ev);
          const h = ev.isGhost ? 7 : ev.isFill ? 11 : 10;
          const w = Math.max(2.6, Math.min(7, rawW));
          const opacity = ev.isGhost ? 0.5 : Math.max(0.45, ev.velocity / 127);
          const fill = ev.isFill ? '#F6D365' : accent;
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
              fill={ev.isPassing ? '#9AD0F2' : accent}
              opacity={opacity}
            />
          );
        }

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
      <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(30,168,150,0.28)" strokeWidth="0.6" />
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
    bars === 4 ? 'w-full' : bars === 8 ? 'min-w-[840px]' : 'min-w-[1640px]';

  const getPatchCaption = (id: TrackId): string => {
    if (id === 'drums') return engineMode === 'SF2' ? 'SF2 Drum Kit' : 'Acoustic Kit';
    if (id === 'bass') return BASS_PATCHES.find((p) => p.id === bassPatch)?.label ?? 'Bass';
    return KEYS_PATCHES.find((p) => p.id === keysPatch)?.label ?? 'Keys';
  };

  return (
    <section
      aria-label="4-track MIDI and audio timeline"
      className="studio-glass relative z-10 overflow-hidden rounded-2xl border"
    >
      <div className="flex w-full min-w-0">
        {/* Slim Sticky Left Track Headers */}
        <div className="w-[218px] shrink-0 border-r border-white/[0.08] bg-[#14161B] sm:w-[236px] lg:w-[252px]">
          {/* Header corner spacer aligned to bar ruler */}
          <div className="flex h-8 items-center justify-between border-b border-white/[0.08] bg-[#181A20] px-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9BA1AE]">
              Tracks
            </span>
            <span className="font-lcd text-[10px] text-[#9BA1AE]">
              {timeSig} · {bars}B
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
                className={`flex min-h-[104px] flex-col justify-between gap-1 border-b border-white/[0.08] px-2 py-2 transition ${
                  isSelected ? 'bg-[#1D2027]' : 'bg-[#16181E]'
                }`}
              >
                {/* Row 1: Track Icon + Crisp Track Name (+ subtle patch caption) */}
                <button
                  type="button"
                  onClick={() => onSelectTrack(meta.id)}
                  className="flex min-w-0 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.06]"
                    style={{ backgroundColor: `${meta.accent}20`, color: meta.accent }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-xs font-bold text-[#F8FAFC]">
                      {meta.name}
                    </div>
                    <div className="truncate text-[10px] font-medium text-[#8C93A3]">
                      {getPatchCaption(meta.id)}
                    </div>
                  </div>
                </button>

                {/* Row 2: Compact M / S + Slim Volume Slider + ↓ MID */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Mute ${meta.name}`}
                    aria-pressed={state.muted}
                    onClick={() => onChangeTrackMixer(meta.id, { muted: !state.muted })}
                    className={`font-lcd flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition ${
                      state.muted
                        ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                        : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:text-white'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    aria-label={`Solo ${meta.name}`}
                    aria-pressed={state.solo}
                    onClick={() => onChangeTrackMixer(meta.id, { solo: !state.solo })}
                    className={`font-lcd flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition ${
                      state.solo
                        ? 'border-[#22C55E]/70 bg-[#22C55E]/20 text-[#22C55E]'
                        : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:text-white'
                    }`}
                  >
                    S
                  </button>
                  <input
                    type="range"
                    aria-label={`${meta.name} volume`}
                    min={0}
                    max={100}
                    value={state.volume}
                    onChange={(e) =>
                      onChangeTrackMixer(meta.id, { volume: Number(e.target.value) })
                    }
                    className="track-vol-slider min-w-0 flex-1"
                    style={{ '--slider-accent': meta.accent } as CSSProperties}
                  />
                  <button
                    type="button"
                    data-testid={`export-${meta.id}-mid-btn`}
                    aria-label={`Export ${meta.name} MIDI stem`}
                    onClick={() => onExportTrackMidi(meta.id)}
                    className="font-lcd flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border transition active:scale-95"
                    style={{
                      borderColor: `${meta.accent}55`,
                      backgroundColor: `${meta.accent}18`,
                      color: meta.accent,
                    }}
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            );
          })}

          {/* 4th Track Header: Slim Audio Loop WAV */}
          <div
            data-testid="track-row-audio"
            style={{
              borderLeftWidth: 3,
              borderLeftColor: audioLoopMeta ? '#1EA896' : 'transparent',
            }}
            className="flex min-h-[104px] flex-col justify-between gap-1 border-t border-white/[0.08] bg-[#16181E] px-2 py-2"
          >
            {/* Row 1: Icon + Name + Sync caption */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-[#1EA896]/20 text-[#4ED6C4]">
                  <AudioLines className="h-4 w-4" />
                </span>
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-xs font-bold text-[#F8FAFC]">
                    Audio Loop WAV
                  </div>
                  <div className="font-lcd truncate text-[10px] text-[#8C93A3]">
                    {audioLoopMeta
                      ? `${audioLoopMixer.sourceBpm} BPM${audioLoopMixer.syncBpm ? ' · SYNC' : ''}`
                      : 'WAV / MP3 / M4A'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="audio-sync-toggle"
                aria-pressed={audioLoopMixer.syncBpm}
                onClick={() =>
                  onChangeAudioLoopMixer({ syncBpm: !audioLoopMixer.syncBpm })
                }
                className={`font-lcd shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold transition ${
                  audioLoopMixer.syncBpm
                    ? 'border-[#1EA896]/60 bg-[#1EA896]/15 text-[#4ED6C4]'
                    : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE]'
                }`}
              >
                {audioLoopMixer.syncBpm ? 'Sync' : 'Orig'}
              </button>
            </div>

            {/* Row 2: M, S, Load .wav / Clear */}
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
                className={`font-lcd flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition ${
                  audioLoopMixer.muted
                    ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                    : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:text-white'
                }`}
              >
                M
              </button>
              <button
                type="button"
                aria-label="Solo Audio Loop"
                aria-pressed={audioLoopMixer.solo}
                onClick={() => onChangeAudioLoopMixer({ solo: !audioLoopMixer.solo })}
                className={`font-lcd flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition ${
                  audioLoopMixer.solo
                    ? 'border-[#22C55E]/70 bg-[#22C55E]/20 text-[#22C55E]'
                    : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:text-white'
                }`}
              >
                S
              </button>
              <button
                type="button"
                data-testid="load-audio-loop-btn"
                disabled={audioLoopLoading}
                onClick={() => audioInputRef.current?.click()}
                className="flex h-[44px] min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-[#1EA896]/55 bg-[#1EA896]/15 px-1.5 text-[10px] font-semibold text-[#4ED6C4] transition hover:bg-[#1EA896]/25 active:scale-95 disabled:opacity-50"
              >
                <Upload className="h-3 w-3 shrink-0" />
                <span className="truncate">{audioLoopLoading ? 'Load…' : 'Load .wav'}</span>
              </button>
              {audioLoopMeta && (
                <button
                  type="button"
                  data-testid="clear-audio-loop-btn"
                  aria-label="Clear audio loop"
                  onClick={onClearAudioLoop}
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0E0F12] text-rose-300 transition hover:border-rose-500/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Right Bar Region Lanes */}
        <div className="studio-scroll min-w-0 flex-1 overflow-x-auto bg-[#0E0F12]">
          <div className={`relative ${laneMinWidthClass}`}>
            {/* Bar Ruler */}
            <div
              className="grid h-8 border-b border-white/[0.08] bg-[#181A20]"
              style={{ gridTemplateColumns: `repeat(${bars}, minmax(0, 1fr))` }}
            >
              {barIndices.map((barIdx) => {
                const isActiveBar = isPlaying && currentBar === barIdx;
                const isFillBar = (barIdx + 1) % 4 === 0 && autoFill && humanize > 0;
                return (
                  <div
                    key={`ruler-bar-${barIdx}`}
                    className={`font-lcd flex items-center justify-between border-r border-white/[0.06] px-2 text-[11px] font-bold last:border-r-0 ${
                      isActiveBar ? 'bg-[#22C55E]/15 text-[#22C55E]' : 'text-[#9BA1AE]'
                    }`}
                  >
                    <span>Bar {barIdx + 1}</span>
                    {isFillBar && (
                      <span className="rounded bg-[#D9912A]/20 px-1 py-0 text-[9px] font-bold text-[#F1B65A]">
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
                  className="grid min-h-[104px] items-stretch border-b border-white/[0.08] p-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${bars}, minmax(0, 1fr))`,
                    gap: '6px',
                  }}
                >
                  {barIndices.map((barIdx) => {
                    const chordSymbol = chords[barIdx % Math.max(1, chords.length)] ?? 'Imaj7';
                    const isFillBar =
                      meta.id === 'drums' && (barIdx + 1) % 4 === 0 && autoFill && humanize > 0;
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
                          borderColor:
                            isSelected || isCurrentBar
                              ? meta.regionActiveBorder
                              : meta.regionBorder,
                        }}
                        className={`relative flex min-h-[90px] flex-col overflow-hidden rounded-xl border text-left transition hover:brightness-110 active:scale-[0.99] ${
                          isMuted ? 'opacity-45' : 'opacity-100'
                        }`}
                      >
                        {/* Region Header Strip */}
                        <div
                          className="flex items-center justify-between gap-1 px-2 py-1"
                          style={{ backgroundColor: `${meta.accent}20` }}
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
                              className="font-lcd shrink-0 rounded bg-[#D9912A] px-1 py-0 text-[9px] font-bold text-[#0E0F12]"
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
            <div className="min-h-[104px] border-t border-white/[0.08] p-1.5">
              {audioLoopMeta ? (
                <div
                  data-testid="audio-loop-region"
                  className={`relative flex h-full min-h-[90px] flex-col overflow-hidden rounded-xl border border-[#1EA896]/45 bg-[#1EA896]/12 transition ${
                    audioLoopMixer.muted ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 bg-[#1EA896]/20 px-2.5 py-1">
                    <span
                      data-testid="audio-loop-name"
                      className="font-lcd truncate text-[10px] font-bold text-[#4ED6C4]"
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
                      accent="#1EA896"
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="flex h-full min-h-[90px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#1EA896]/38 bg-[#1EA896]/[0.04] px-3 text-center transition hover:border-[#1EA896]/70 hover:bg-[#1EA896]/[0.08]"
                >
                  <span className="text-xs font-semibold text-[#4ED6C4]">
                    Load .wav acoustic drum loop
                  </span>
                  <span className="font-lcd text-[10px] text-[#8C93A3]">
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
