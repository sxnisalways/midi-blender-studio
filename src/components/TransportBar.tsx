import { Download, Minus, Play, Plus, Square } from 'lucide-react';
import { MUSICAL_KEYS, MusicalKey, TimeSignature } from '../data/styleDna';
import type { EngineMode } from '../audio/soundEngine';

interface TransportBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  timeSig: TimeSignature;
  onChangeTimeSig: (sig: TimeSignature) => void;
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  musicalKey: MusicalKey;
  onChangeKey: (key: MusicalKey) => void;
  bars: 4 | 8 | 16;
  onChangeBars: (bars: 4 | 8 | 16) => void;
  engineMode: EngineMode;
  onExportMidi: () => void;
  currentBar: number;
}

const ENGINE_STYLE: Record<EngineMode, string> = {
  SF2: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40',
  SAMPLE: 'bg-[#6366F1]/15 text-[#A5B4FC] border-[#6366F1]/40',
  SYNTH: 'bg-[#7C3AED]/15 text-[#C4B5FD] border-[#7C3AED]/40',
};

export function TransportBar({
  isPlaying,
  onTogglePlay,
  timeSig,
  onChangeTimeSig,
  bpm,
  onChangeBpm,
  musicalKey,
  onChangeKey,
  bars,
  onChangeBars,
  engineMode,
  onExportMidi,
  currentBar,
}: TransportBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b studio-border bg-[#0F172A]/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        {/* Brand + Engine Badge */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C3AED]/20 border border-[#7C3AED]/40">
            <div className="grid grid-cols-2 gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#7C3AED]" />
              <span className="h-2 w-2 rounded-sm bg-[#22C55E]" />
              <span className="h-2 w-2 rounded-sm bg-[#6366F1]" />
              <span className="h-2 w-2 rounded-sm bg-[#F8FAFC]/80" />
            </div>
          </div>
          <div className="leading-tight">
            <h1 className="font-display text-lg tracking-wide text-[#F8FAFC] sm:text-xl">
              MIDI BLENDER
            </h1>
            <div className="flex items-center gap-1.5">
              <span
                data-testid="engine-badge"
                className={`font-lcd inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider ${ENGINE_STYLE[engineMode]}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {engineMode}
              </span>
              <span className="font-lcd text-[10px] text-[#94A3B8]">
                BAR {String(currentBar + 1).padStart(2, '0')}/{String(bars).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>

        {/* Transport & Core Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Play / Stop */}
          <button
            type="button"
            data-testid="play-toggle-btn"
            onClick={onTogglePlay}
            className={`inline-flex min-h-[44px] min-w-[96px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition active:scale-95 ${
              isPlaying
                ? 'bg-[#22C55E] text-[#052E16] shadow-[0_0_20px_rgba(34,197,94,0.45)]'
                : 'bg-[#151C2F] text-[#F8FAFC] border studio-border hover:border-[#22C55E]/60'
            }`}
          >
            {isPlaying ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            {isPlaying ? 'STOP' : 'PLAY'}
          </button>

          {/* 6/8 ↔ 4/4 Toggle */}
          <div
            role="group"
            aria-label="Time signature"
            className="inline-flex min-h-[44px] items-center rounded-xl border studio-border bg-[#090C14] p-1"
          >
            <button
              type="button"
              data-testid="sig-68"
              onClick={() => onChangeTimeSig('6/8')}
              aria-pressed={timeSig === '6/8'}
              className={`font-lcd min-h-[36px] min-w-[48px] rounded-lg px-2.5 text-xs font-bold transition ${
                timeSig === '6/8'
                  ? 'bg-[#7C3AED] text-[#F8FAFC] shadow-[0_0_12px_rgba(124,58,237,0.45)]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              6/8
            </button>
            <button
              type="button"
              data-testid="sig-44"
              onClick={() => onChangeTimeSig('4/4')}
              aria-pressed={timeSig === '4/4'}
              className={`font-lcd min-h-[36px] min-w-[48px] rounded-lg px-2.5 text-xs font-bold transition ${
                timeSig === '4/4'
                  ? 'bg-[#7C3AED] text-[#F8FAFC] shadow-[0_0_12px_rgba(124,58,237,0.45)]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              4/4
            </button>
          </div>

          {/* BPM Stepper */}
          <div className="inline-flex min-h-[44px] items-center rounded-xl border studio-border bg-[#090C14] px-1">
            <button
              type="button"
              aria-label="Decrease BPM"
              onClick={() => onChangeBpm(Math.max(60, bpm - 1))}
              className="flex h-11 w-9 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#151C2F] hover:text-[#F8FAFC]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <div className="flex flex-col items-center px-1.5 leading-none">
              <span className="font-lcd text-sm font-bold text-[#F8FAFC]" data-testid="bpm-readout">
                {bpm}
              </span>
              <span className="text-[9px] font-medium tracking-wider text-[#94A3B8]">BPM</span>
            </div>
            <button
              type="button"
              aria-label="Increase BPM"
              onClick={() => onChangeBpm(Math.min(180, bpm + 1))}
              className="flex h-11 w-9 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#151C2F] hover:text-[#F8FAFC]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Key Selector */}
          <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border studio-border bg-[#090C14] px-2.5">
            <span className="text-[10px] font-semibold tracking-wider text-[#94A3B8]">KEY</span>
            <select
              aria-label="Musical key"
              value={musicalKey}
              onChange={(e) => onChangeKey(e.target.value as MusicalKey)}
              className="font-lcd min-h-[36px] bg-transparent text-xs font-bold text-[#F8FAFC] focus:outline-none"
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k} className="bg-[#0F172A] text-[#F8FAFC]">
                  {k}
                </option>
              ))}
            </select>
          </label>

          {/* Bars Selector */}
          <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border studio-border bg-[#090C14] px-2.5">
            <span className="text-[10px] font-semibold tracking-wider text-[#94A3B8]">BARS</span>
            <select
              aria-label="Export bars"
              value={bars}
              onChange={(e) => onChangeBars(Number(e.target.value) as 4 | 8 | 16)}
              className="font-lcd min-h-[36px] bg-transparent text-xs font-bold text-[#F8FAFC] focus:outline-none"
            >
              <option value={4} className="bg-[#0F172A] text-[#F8FAFC]">4</option>
              <option value={8} className="bg-[#0F172A] text-[#F8FAFC]">8</option>
              <option value={16} className="bg-[#0F172A] text-[#F8FAFC]">16</option>
            </select>
          </label>

          {/* Export .MID */}
          <button
            type="button"
            data-testid="export-mid-btn"
            onClick={onExportMidi}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 text-sm font-semibold text-[#F8FAFC] shadow-[0_0_20px_rgba(124,58,237,0.35)] transition hover:bg-[#6D28D9] active:scale-95"
          >
            <Download className="h-4 w-4" />
            <span>.MID</span>
          </button>
        </div>
      </div>
    </header>
  );
}
