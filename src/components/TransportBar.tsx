import {
  Download,
  Hand,
  Minus,
  Plus,
  Play,
  Redo2,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  Undo2,
  Volume2,
} from 'lucide-react';
import { MUSICAL_KEYS, MusicalKey, TimeSignature } from '../data/styleDna';
import type { EngineMode } from '../audio/soundEngine';

interface TransportBarProps {
  isPlaying: boolean;
  isCountingIn: boolean;
  countInBeat: number;
  countInEnabled: boolean;
  onToggleCountIn: () => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  onTapTempo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePlay: () => void;
  onRewind: () => void;
  timeSig: TimeSignature;
  onChangeTimeSig: (sig: TimeSignature) => void;
  bpm: number;
  onChangeBpm: (bpm: number | ((prev: number) => number)) => void;
  halfTime: boolean;
  onToggleHalfTime: () => void;
  musicalKey: MusicalKey;
  onChangeKey: (key: MusicalKey) => void;
  bars: 4 | 8 | 16;
  onChangeBars: (bars: 4 | 8 | 16) => void;
  engineMode: EngineMode;
  onExportMidi: () => void;
  onOpenDna: () => void;
  onOpenFx: () => void;
  currentBar: number;
  currentStep: number;
}

const ENGINE_STYLE: Record<EngineMode, string> = {
  SF2: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40',
  SAMPLE: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/40',
  SYNTH: 'bg-[#A855F7]/15 text-[#C084FC] border-[#A855F7]/40',
};

export function TransportBar({
  isPlaying,
  isCountingIn,
  countInBeat,
  countInEnabled,
  onToggleCountIn,
  metronomeEnabled,
  onToggleMetronome,
  onTapTempo,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onTogglePlay,
  onRewind,
  timeSig,
  onChangeTimeSig,
  bpm,
  onChangeBpm,
  halfTime,
  onToggleHalfTime,
  musicalKey,
  onChangeKey,
  bars,
  onChangeBars,
  engineMode,
  onExportMidi,
  onOpenDna,
  onOpenFx,
  currentBar,
  currentStep,
}: TransportBarProps) {
  const stepsPerBeat = timeSig === '6/8' ? 2 : 4;
  const beatNumber = Math.floor(currentStep / stepsPerBeat) + 1;
  const effectiveBpm = halfTime ? bpm * 0.5 : bpm;

  return (
    <header
      data-testid="transport-bar"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}
      className="sticky top-0 z-40 border-b border-white/[0.12] bg-[#1C1C1E] shadow-[0_6px_20px_rgba(0,0,0,0.45)]"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 pb-2 sm:px-4">
        {/* Left: Rewind, Play/Stop, LCD Bar.Beat, Undo/Redo */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="rewind-btn"
            aria-label="Rewind to bar 1"
            onClick={onRewind}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.09] bg-[#232326] text-[#E4E4E7] transition hover:border-white/25 hover:text-white active:scale-95"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            data-testid="play-toggle-btn"
            onClick={onTogglePlay}
            className={`inline-flex min-h-[44px] min-w-[88px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition active:scale-95 ${
              isPlaying || isCountingIn
                ? 'bg-[#22C55E] text-[#052E16] shadow-[0_0_18px_rgba(34,197,94,0.45)]'
                : 'border border-white/[0.12] bg-[#232326] text-[#F8FAFC] hover:border-[#22C55E]/70'
            }`}
          >
            {isPlaying || isCountingIn ? (
              <Square className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {isPlaying || isCountingIn ? 'STOP' : 'PLAY'}
          </button>

          {/* Bar.Beat / COUNT-IN LCD + Engine pill */}
          <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.09] bg-[#111214] px-2.5">
            <div className="flex flex-col leading-none">
              <span
                data-testid="bar-beat-readout"
                className={`font-lcd text-base font-bold tracking-tight ${
                  isCountingIn ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                }`}
              >
                {isCountingIn ? `COUNT-IN` : `${currentBar + 1}.${beatNumber}`}
              </span>
              <span className="text-[9px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                {isCountingIn ? `BEAT ${countInBeat}` : 'BAR.BEAT'}
              </span>
            </div>
            <span
              data-testid="engine-badge"
              className={`font-lcd hidden items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider xl:inline-flex ${ENGINE_STYLE[engineMode]}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {engineMode}
            </span>
          </div>

          <button
            type="button"
            data-testid="undo-btn"
            aria-label="Undo last edit"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.09] bg-[#232326] text-[#E4E4E7] transition hover:border-white/25 hover:text-white active:scale-95 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-testid="redo-btn"
            aria-label="Redo edit"
            disabled={!canRedo}
            onClick={onRedo}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.09] bg-[#232326] text-[#E4E4E7] transition hover:border-white/25 hover:text-white active:scale-95 disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        {/* Center: Compact GarageBand LCD Pill (BPM, Tap, 0.5x, Count-In, Metronome, Time Sig, Key, Bars) */}
        <div className="flex min-h-[44px] flex-wrap items-center gap-1 rounded-2xl border border-white/[0.09] bg-[#111214] px-2 py-1">
          {/* BPM Stepper (40–200) */}
          <div className="inline-flex items-center">
            <button
              type="button"
              data-testid="bpm-dec-btn"
              aria-label="Decrease BPM"
              onClick={() => onChangeBpm((prev) => Math.max(40, prev - 1))}
              className="flex h-11 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-[#232326] hover:text-white active:scale-95"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <div className="flex min-w-[44px] flex-col items-center leading-none">
              <span
                className="font-lcd text-sm font-bold text-[#F8FAFC]"
                data-testid="bpm-readout"
              >
                {bpm}
              </span>
              <span className="text-[9px] font-medium tracking-wider text-[#A1A1AA]">
                {halfTime ? `EFF ${effectiveBpm}` : 'BPM'}
              </span>
            </div>
            <button
              type="button"
              data-testid="bpm-inc-btn"
              aria-label="Increase BPM"
              onClick={() => onChangeBpm((prev) => Math.min(200, prev + 1))}
              className="flex h-11 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-[#232326] hover:text-white active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Tap Tempo */}
          <button
            type="button"
            data-testid="tap-tempo-btn"
            aria-label="Tap tempo"
            onClick={onTapTempo}
            className="font-lcd inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-white/[0.09] bg-[#1C1C1E] px-2 text-[10px] font-bold text-[#E4E4E7] transition hover:border-[#38BDF8]/60 hover:text-white active:scale-95"
          >
            <Hand className="h-3 w-3 text-[#38BDF8]" />
            <span>TAP</span>
          </button>

          {/* Half-Time 0.5x Toggle */}
          <button
            type="button"
            data-testid="half-time-toggle"
            aria-pressed={halfTime}
            aria-label="Toggle Half-Time 0.5x groove speed"
            onClick={onToggleHalfTime}
            className={`font-lcd inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-[11px] font-bold transition active:scale-95 ${
              halfTime
                ? 'border-[#14B8A6] bg-[#14B8A6]/20 text-[#2DD4BF]'
                : 'border-white/[0.09] bg-[#1C1C1E] text-[#A1A1AA] hover:text-[#F8FAFC]'
            }`}
          >
            0.5x
          </button>

          {/* Count-In 1 Bar Toggle */}
          <button
            type="button"
            data-testid="count-in-toggle"
            aria-pressed={countInEnabled}
            aria-label="Toggle 1-bar count-in before playback"
            onClick={onToggleCountIn}
            className={`font-lcd inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-bold transition active:scale-95 ${
              countInEnabled
                ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FBBF24]'
                : 'border-white/[0.09] bg-[#1C1C1E] text-[#A1A1AA] hover:text-[#F8FAFC]'
            }`}
          >
            <Timer className="h-3 w-3" />
            <span>1234</span>
          </button>

          {/* Metronome Click Toggle */}
          <button
            type="button"
            data-testid="metronome-toggle"
            aria-pressed={metronomeEnabled}
            aria-label="Toggle metronome click"
            onClick={onToggleMetronome}
            className={`inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border transition active:scale-95 ${
              metronomeEnabled
                ? 'border-[#A855F7] bg-[#A855F7]/20 text-[#D8B4FE]'
                : 'border-white/[0.09] bg-[#1C1C1E] text-[#A1A1AA] hover:text-[#F8FAFC]'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>

          <span className="h-6 w-px bg-white/[0.09]" aria-hidden="true" />

          {/* Time Sig 6/8 ↔ 4/4 Toggle */}
          <div
            role="group"
            aria-label="Time signature"
            className="inline-flex items-center rounded-xl bg-[#1C1C1E] p-0.5"
          >
            <button
              type="button"
              data-testid="sig-68"
              onClick={() => onChangeTimeSig('6/8')}
              aria-pressed={timeSig === '6/8'}
              className={`font-lcd min-h-[40px] min-w-[42px] rounded-lg px-1.5 text-xs font-bold transition ${
                timeSig === '6/8'
                  ? 'bg-[#F59E0B] text-[#111214]'
                  : 'text-[#A1A1AA] hover:text-[#F8FAFC]'
              }`}
            >
              6/8
            </button>
            <button
              type="button"
              data-testid="sig-44"
              onClick={() => onChangeTimeSig('4/4')}
              aria-pressed={timeSig === '4/4'}
              className={`font-lcd min-h-[40px] min-w-[42px] rounded-lg px-1.5 text-xs font-bold transition ${
                timeSig === '4/4'
                  ? 'bg-[#F59E0B] text-[#111214]'
                  : 'text-[#A1A1AA] hover:text-[#F8FAFC]'
              }`}
            >
              4/4
            </button>
          </div>

          <span className="h-6 w-px bg-white/[0.09]" aria-hidden="true" />

          {/* Key Selector */}
          <label className="inline-flex items-center gap-1 px-1">
            <span className="text-[10px] font-semibold tracking-wider text-[#A1A1AA]">
              KEY
            </span>
            <select
              aria-label="Musical key"
              value={musicalKey}
              onChange={(e) => onChangeKey(e.target.value as MusicalKey)}
              className="font-lcd min-h-[34px] cursor-pointer rounded bg-transparent text-xs font-bold text-[#38BDF8] focus:outline-none"
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k} className="bg-[#1C1C1E] text-[#F8FAFC]">
                  {k}
                </option>
              ))}
            </select>
          </label>

          {/* Bars Selector */}
          <label className="inline-flex items-center gap-1 px-1">
            <span className="text-[10px] font-semibold tracking-wider text-[#A1A1AA]">
              BAR
            </span>
            <select
              aria-label="Export bars"
              value={bars}
              onChange={(e) => onChangeBars(Number(e.target.value) as 4 | 8 | 16)}
              className="font-lcd min-h-[34px] cursor-pointer rounded bg-transparent text-xs font-bold text-[#A855F7] focus:outline-none"
            >
              <option value={4} className="bg-[#1C1C1E] text-[#F8FAFC]">4</option>
              <option value={8} className="bg-[#1C1C1E] text-[#F8FAFC]">8</option>
              <option value={16} className="bg-[#1C1C1E] text-[#F8FAFC]">16</option>
            </select>
          </label>
        </div>

        {/* Right: DNA, FX / .SF2, .MID All */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="open-dna-btn"
            onClick={onOpenDna}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-white/[0.09] bg-[#232326] px-2.5 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#A855F7]/70 hover:text-white active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#A855F7]" />
            <span>DNA</span>
          </button>

          <button
            type="button"
            data-testid="open-fx-btn"
            onClick={onOpenFx}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-white/[0.09] bg-[#232326] px-2.5 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#38BDF8]/70 hover:text-white active:scale-95"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>FX</span>
          </button>

          <button
            type="button"
            data-testid="export-mid-btn"
            onClick={onExportMidi}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#22C55E] px-3 text-xs font-bold text-[#052E16] shadow-[0_0_16px_rgba(34,197,94,0.3)] transition hover:bg-[#16A34A] active:scale-95 sm:px-3.5"
          >
            <Download className="h-4 w-4" />
            <span>.MID All</span>
          </button>
        </div>
      </div>
    </header>
  );
}
