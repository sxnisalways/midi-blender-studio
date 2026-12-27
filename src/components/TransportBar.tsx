import {
  Download,
  Hand,
  HardDrive,
  Minus,
  Plus,
  Play,
  Redo2,
  SkipBack,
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
  sf2TotalMb: string;
  sf2RamWarning?: boolean;
  onExportMidi: () => void;
  onOpenDna?: () => void;
  onOpenFx: () => void;
  currentBar: number;
  currentStep: number;
}

const ENGINE_STYLE: Record<EngineMode, string> = {
  SF2: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35',
  SAMPLE: 'bg-[#3B9EDB]/15 text-[#67BDF2] border-[#3B9EDB]/35',
  SYNTH: 'bg-[#9D6FE8]/15 text-[#C3A3F5] border-[#9D6FE8]/35',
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
  sf2TotalMb,
  sf2RamWarning = false,
  onExportMidi,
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
      className="studio-sticky sticky top-0 z-40 border-b border-white/[0.08] bg-[#14161B]"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 pb-2 sm:px-4">
        {/* Left: Minimalist Icon Transport + Undo/Redo */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="rewind-btn"
            aria-label="Rewind to bar 1"
            onClick={onRewind}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#191B21] text-[#D4D8E1] transition hover:border-white/20 hover:text-white active:scale-95"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            data-testid="play-toggle-btn"
            onClick={onTogglePlay}
            className={`inline-flex min-h-[44px] min-w-[82px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold tracking-wide transition active:scale-95 ${
              isPlaying || isCountingIn
                ? 'bg-[#22C55E] text-[#052E16] shadow-[0_0_18px_rgba(34,197,94,0.42)]'
                : 'border border-white/[0.12] bg-[#191B21] text-[#F8FAFC] hover:border-[#22C55E]/70'
            }`}
          >
            {isPlaying || isCountingIn ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{isPlaying || isCountingIn ? 'STOP' : 'PLAY'}</span>
          </button>

          <button
            type="button"
            data-testid="undo-btn"
            aria-label="Undo last edit"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#191B21] text-[#D4D8E1] transition hover:border-white/20 hover:text-white active:scale-95 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-testid="redo-btn"
            aria-label="Redo edit"
            disabled={!canRedo}
            onClick={onRedo}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#191B21] text-[#D4D8E1] transition hover:border-white/20 hover:text-white active:scale-95 disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        {/* Center: Floating LCD Pill (Bar.Beat, BPM, Tap, 6/8↔4/4, Half-Time, Key, Bars) */}
        <div className="studio-lcd flex min-h-[44px] flex-wrap items-center gap-1 rounded-2xl px-2 py-0.5">
          {/* Live Bar.Beat / COUNT-IN */}
          <div className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0E0F12]/90 px-2">
            <div className="flex flex-col leading-none">
              <span
                data-testid="bar-beat-readout"
                className={`font-lcd text-sm font-bold tracking-tight ${
                  isCountingIn ? 'text-[#D9912A]' : 'text-[#22C55E]'
                }`}
              >
                {isCountingIn ? 'COUNT-IN' : `${currentBar + 1}.${beatNumber}`}
              </span>
              <span className="text-[8px] font-medium uppercase tracking-wider text-[#8C93A3]">
                {isCountingIn ? `BEAT ${countInBeat}` : 'BAR.BEAT'}
              </span>
            </div>
            <span
              data-testid="engine-badge"
              className={`font-lcd hidden items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-semibold tracking-wider xl:inline-flex ${ENGINE_STYLE[engineMode]}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {engineMode}
            </span>
          </div>

          <span className="h-5 w-px bg-white/[0.08]" aria-hidden="true" />

          {/* BPM Stepper (40–200) */}
          <div className="inline-flex items-center">
            <button
              type="button"
              data-testid="bpm-dec-btn"
              aria-label="Decrease BPM"
              onClick={() => onChangeBpm((prev) => Math.max(40, prev - 1))}
              className="flex h-[44px] w-[36px] items-center justify-center rounded-lg text-[#9BA1AE] hover:bg-white/[0.06] hover:text-white active:scale-95"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <div className="flex min-w-[40px] flex-col items-center leading-none">
              <span
                className="font-lcd text-sm font-bold text-[#F8FAFC]"
                data-testid="bpm-readout"
              >
                {bpm}
              </span>
              <span className="text-[8px] font-medium tracking-wider text-[#8C93A3]">
                {halfTime ? `EFF ${effectiveBpm}` : 'BPM'}
              </span>
            </div>
            <button
              type="button"
              data-testid="bpm-inc-btn"
              aria-label="Increase BPM"
              onClick={() => onChangeBpm((prev) => Math.min(200, prev + 1))}
              className="flex h-[44px] w-[36px] items-center justify-center rounded-lg text-[#9BA1AE] hover:bg-white/[0.06] hover:text-white active:scale-95"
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
            className="font-lcd inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#191B21] px-2 text-[10px] font-bold text-[#D4D8E1] transition hover:border-[#3B9EDB]/60 hover:text-white active:scale-95"
          >
            <Hand className="h-3 w-3 text-[#3B9EDB]" />
            <span>TAP</span>
          </button>

          {/* Time Sig 6/8 ↔ 4/4 Toggle */}
          <div
            role="group"
            aria-label="Time signature"
            className="inline-flex items-center rounded-xl bg-[#191B21] p-0.5"
          >
            <button
              type="button"
              data-testid="sig-68"
              onClick={() => onChangeTimeSig('6/8')}
              aria-pressed={timeSig === '6/8'}
              className={`font-lcd min-h-[40px] min-w-[40px] rounded-lg px-1.5 text-xs font-bold transition ${
                timeSig === '6/8'
                  ? 'bg-[#D9912A] text-[#0E0F12]'
                  : 'text-[#9BA1AE] hover:text-[#F8FAFC]'
              }`}
            >
              6/8
            </button>
            <button
              type="button"
              data-testid="sig-44"
              onClick={() => onChangeTimeSig('4/4')}
              aria-pressed={timeSig === '4/4'}
              className={`font-lcd min-h-[40px] min-w-[40px] rounded-lg px-1.5 text-xs font-bold transition ${
                timeSig === '4/4'
                  ? 'bg-[#D9912A] text-[#0E0F12]'
                  : 'text-[#9BA1AE] hover:text-[#F8FAFC]'
              }`}
            >
              4/4
            </button>
          </div>

          {/* Half-Time 0.5x Toggle */}
          <button
            type="button"
            data-testid="half-time-toggle"
            aria-pressed={halfTime}
            aria-label="Toggle Half-Time 0.5x groove speed"
            onClick={onToggleHalfTime}
            className={`font-lcd inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-[10px] font-bold transition active:scale-95 ${
              halfTime
                ? 'border-[#1EA896] bg-[#1EA896]/20 text-[#4ED6C4]'
                : 'border-white/[0.08] bg-[#191B21] text-[#9BA1AE] hover:text-[#F8FAFC]'
            }`}
          >
            0.5x
          </button>

          <span className="h-5 w-px bg-white/[0.08]" aria-hidden="true" />

          {/* Key Selector */}
          <label className="inline-flex items-center gap-1 px-1">
            <span className="text-[9px] font-semibold tracking-wider text-[#8C93A3]">
              KEY
            </span>
            <select
              aria-label="Musical key"
              value={musicalKey}
              onChange={(e) => onChangeKey(e.target.value as MusicalKey)}
              className="font-lcd min-h-[34px] cursor-pointer rounded bg-transparent text-xs font-bold text-[#3B9EDB] focus:outline-none"
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k} className="bg-[#181A20] text-[#F8FAFC]">
                  {k}
                </option>
              ))}
            </select>
          </label>

          {/* Bars Selector */}
          <label className="inline-flex items-center gap-1 px-1">
            <span className="text-[9px] font-semibold tracking-wider text-[#8C93A3]">
              BAR
            </span>
            <select
              aria-label="Export bars"
              value={bars}
              onChange={(e) => onChangeBars(Number(e.target.value) as 4 | 8 | 16)}
              className="font-lcd min-h-[34px] cursor-pointer rounded bg-transparent text-xs font-bold text-[#9D6FE8] focus:outline-none"
            >
              <option value={4} className="bg-[#181A20] text-[#F8FAFC]">4</option>
              <option value={8} className="bg-[#181A20] text-[#F8FAFC]">8</option>
              <option value={16} className="bg-[#181A20] text-[#F8FAFC]">16</option>
            </select>
          </label>
        </div>

        {/* Right: Count-In, Metronome, .MID All, SF2 RAM Status */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="count-in-toggle"
            aria-pressed={countInEnabled}
            aria-label="Toggle 1-bar count-in before playback"
            onClick={onToggleCountIn}
            className={`font-lcd inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-bold transition active:scale-95 ${
              countInEnabled
                ? 'border-[#D9912A] bg-[#D9912A]/20 text-[#F1B65A]'
                : 'border-white/[0.08] bg-[#191B21] text-[#9BA1AE] hover:text-[#F8FAFC]'
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            <span>1234</span>
          </button>

          <button
            type="button"
            data-testid="metronome-toggle"
            aria-pressed={metronomeEnabled}
            aria-label="Toggle metronome click"
            onClick={onToggleMetronome}
            className={`inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border transition active:scale-95 ${
              metronomeEnabled
                ? 'border-[#9D6FE8] bg-[#9D6FE8]/20 text-[#C9ACF7]'
                : 'border-white/[0.08] bg-[#191B21] text-[#9BA1AE] hover:text-[#F8FAFC]'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-testid="open-fx-btn"
            aria-label={`Open FX and SoundFont slots, current SF2 RAM ${sf2TotalMb} MB`}
            onClick={onOpenFx}
            className={`font-lcd inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 text-[10px] font-bold transition active:scale-95 ${
              sf2RamWarning
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-white/[0.08] bg-[#191B21] text-[#9BA1AE] hover:border-[#3B9EDB]/60 hover:text-white'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5 text-[#3B9EDB]" />
            <span>SF2 RAM: {sf2TotalMb} MB</span>
          </button>

          <button
            type="button"
            data-testid="export-mid-btn"
            onClick={onExportMidi}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#22C55E] px-3 text-xs font-bold text-[#052E16] shadow-[0_0_16px_rgba(34,197,94,0.28)] transition hover:bg-[#16A34A] active:scale-95 sm:px-3.5"
          >
            <Download className="h-4 w-4" />
            <span>.MID All</span>
          </button>
        </div>
      </div>
    </header>
  );
}
