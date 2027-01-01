import { AudioWaveform, BookmarkPlus, Sliders } from 'lucide-react';
import {
  BASS_PATCHES,
  BASS_STYLE_PROFILES,
  BassPatchId,
  BassStyleId,
} from '../data/styleDna';

interface BassBoardProps {
  bassStyle: BassStyleId;
  bassPatch: BassPatchId;
  density: number;
  humanize: number;
  onSelectBassStyle: (style: BassStyleId) => void;
  onChangeBassPatch: (patch: BassPatchId) => void;
  onChangeDensity: (val: number) => void;
  onChangeHumanize: (val: number) => void;
  onPreviewBass?: () => void;
  onSaveStem: () => void;
}

export function BassBoard({
  bassStyle,
  bassPatch,
  density,
  humanize,
  onSelectBassStyle,
  onChangeBassPatch,
  onChangeDensity,
  onChangeHumanize,
  onPreviewBass,
  onSaveStem,
}: BassBoardProps) {
  return (
    <div data-testid="bass-board" className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AudioWaveform className="h-4 w-4 text-[#3B9EDB]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9BA1AE]">
            Bass Board
          </h2>
          <span className="font-lcd rounded border border-[#3B9EDB]/35 bg-[#3B9EDB]/15 px-2 py-0.5 text-[10px] font-bold text-[#67BDF2]">
            {BASS_STYLE_PROFILES.find((p) => p.id === bassStyle)?.label ?? bassStyle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onPreviewBass && (
            <button
              type="button"
              data-testid="bass-audition-btn"
              onClick={onPreviewBass}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#3B9EDB]/45 bg-[#3B9EDB]/12 px-3 text-xs font-semibold text-[#67BDF2] transition hover:bg-[#3B9EDB]/22 active:scale-95"
            >
              <span>Audition Root</span>
            </button>
          )}
          <button
            type="button"
            data-testid="save-stem-bass-btn"
            aria-label="Save Bass stem"
            onClick={onSaveStem}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0E0F12] px-3 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#3B9EDB]/60 hover:text-white active:scale-95"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[#3B9EDB]" />
            <span>Save Bass</span>
          </button>
        </div>
      </div>

      {/* 4 Selectable Thai Indie Bass Style Cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {BASS_STYLE_PROFILES.map((profile) => {
          const active = bassStyle === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              data-testid={`bass-style-${profile.id}`}
              aria-pressed={active}
              onClick={() => onSelectBassStyle(profile.id)}
              className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                active
                  ? 'border-[#3B9EDB] bg-[#3B9EDB]/20 text-[#F8FAFC] shadow-[0_0_16px_rgba(59,158,219,0.22)]'
                  : 'border-white/[0.08] bg-[#14161B] text-[#D4D8E1] hover:border-white/20 hover:bg-[#191B21]'
              }`}
            >
              <span className="text-xs font-bold">{profile.label}</span>
              <span className="mt-0.5 text-[10px] text-[#9BA1AE]">{profile.subtitle}</span>
            </button>
          );
        })}
      </div>

      {/* Patch Selector + Density & Human Feel Sliders */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/[0.08] bg-[#111214] p-3 md:grid-cols-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
            Bass Patch
          </span>
          <select
            data-testid="bass-patch-select"
            aria-label="Bass patch selector"
            value={bassPatch}
            onChange={(e) => onChangeBassPatch(e.target.value as BassPatchId)}
            className="font-lcd min-h-[44px] cursor-pointer rounded-xl border border-white/[0.1] bg-[#191B21] px-3 text-xs font-semibold text-[#67BDF2] focus:border-[#3B9EDB] focus:outline-none"
          >
            {BASS_PATCHES.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#181A20] text-[#F8FAFC]">
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col justify-center gap-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
              <Sliders className="h-3 w-3 text-[#3B9EDB]" />
              Density
            </span>
            <span className="font-lcd text-[11px] font-bold text-[#F8FAFC]">{density}%</span>
          </div>
          <input
            type="range"
            aria-label="Bass groove density"
            min={20}
            max={100}
            value={density}
            onChange={(e) => onChangeDensity(Number(e.target.value))}
            className="track-vol-slider min-h-[28px] w-full"
            style={{ '--slider-accent': '#3B9EDB' } as React.CSSProperties}
          />
        </label>

        <label className="flex flex-col justify-center gap-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
              Human Feel
            </span>
            <span className="font-lcd text-[11px] font-bold text-[#F8FAFC]">{humanize}%</span>
          </div>
          <input
            type="range"
            aria-label="Bass human feel"
            min={0}
            max={100}
            value={humanize}
            onChange={(e) => onChangeHumanize(Number(e.target.value))}
            className="track-vol-slider min-h-[28px] w-full"
            style={{ '--slider-accent': '#3B9EDB' } as React.CSSProperties}
          />
        </label>
      </div>
    </div>
  );
}
