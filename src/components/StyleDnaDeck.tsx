import { useRef } from 'react';
import { BookmarkPlus, FileDown, FileUp, Sparkles } from 'lucide-react';
import {
  BASS_PATCHES,
  BassPatchId,
  KEYS_PATCHES,
  KeysPatchId,
  StyleDnaPack,
} from '../data/styleDna';
import { ChordEditor } from './ChordEditor';

interface StyleDnaDeckProps {
  presets: StyleDnaPack[];
  activePresetId: string;
  blendPresetId: string;
  blendPct: number;
  swing: number;
  density: number;
  chords: string[];
  sectionBars: 4 | 8;
  currentBar: number;
  selectedChordBar: number | null;
  bassPatch?: BassPatchId;
  keysPatch?: KeysPatchId;
  onChangeBassPatch?: (patch: BassPatchId) => void;
  onChangeKeysPatch?: (patch: KeysPatchId) => void;
  onSaveStem?: (track: 'bass' | 'keys') => void;
  onSelectChordBar: (idx: number | null) => void;
  onUpdateChord: (barIndex: number, chord: string) => void;
  onApplyChordList: (chords: string[]) => void;
  onSelectPreset: (id: string) => void;
  onSelectBlendPreset: (id: string) => void;
  onChangeBlendPct: (val: number) => void;
  onChangeSwing: (val: number) => void;
  onChangeDensity: (val: number) => void;
  onImportDna: (file: File) => void;
  onExportDna: () => void;
  dnaStatus: { type: 'ok' | 'error'; message: string } | null;
}

export function StyleDnaDeck({
  presets,
  activePresetId,
  blendPresetId,
  blendPct,
  swing,
  density,
  chords,
  sectionBars,
  currentBar,
  selectedChordBar,
  bassPatch,
  keysPatch,
  onChangeBassPatch,
  onChangeKeysPatch,
  onSaveStem,
  onSelectChordBar,
  onUpdateChord,
  onApplyChordList,
  onSelectPreset,
  onSelectBlendPreset,
  onChangeBlendPct,
  onChangeSwing,
  onChangeDensity,
  onImportDna,
  onExportDna,
  dnaStatus,
}: StyleDnaDeckProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#A855F7]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
            Style DNA &amp; Chords (Colab Schema v1)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dnaStatus && (
            <span
              data-testid="dna-status"
              className={`font-lcd rounded-lg border px-2 py-1 text-[11px] ${
                dnaStatus.type === 'ok'
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {dnaStatus.message}
            </span>
          )}

          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportDna(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#232326] px-3 text-xs font-medium text-[#F8FAFC] transition hover:border-[#38BDF8]/60"
          >
            <FileUp className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>Import DNA</span>
          </button>

          <button
            type="button"
            onClick={onExportDna}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#14161B] px-3 text-xs font-medium text-[#F8FAFC] transition hover:border-[#9D6FE8]/60"
          >
            <FileDown className="h-3.5 w-3.5 text-[#9D6FE8]" />
            <span>Export DNA</span>
          </button>
        </div>
      </div>

      {/* Relocated Instrument Patch Selectors & Quick Save Stem */}
      {(onChangeBassPatch || onChangeKeysPatch || onSaveStem) && (
        <div
          data-testid="relocated-patch-bar"
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0E0F12]/80 px-2.5 py-2"
        >
          {onChangeBassPatch && bassPatch && (
            <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#14161B] px-2.5 text-[11px] font-semibold text-[#67BDF2]">
              <span className="text-[#9BA1AE]">Bass</span>
              <select
                data-testid="bass-patch-select"
                aria-label="Bass instrument patch"
                value={bassPatch}
                onChange={(e) => onChangeBassPatch(e.target.value as BassPatchId)}
                className="cursor-pointer bg-transparent font-semibold text-[#67BDF2] focus:outline-none"
              >
                {BASS_PATCHES.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#181A20] text-[#F8FAFC]">
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {onChangeKeysPatch && keysPatch && (
            <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#14161B] px-2.5 text-[11px] font-semibold text-[#C9ACF7]">
              <span className="text-[#9BA1AE]">Keys</span>
              <select
                data-testid="keys-patch-select"
                aria-label="Keys or guitar instrument patch"
                value={keysPatch}
                onChange={(e) => onChangeKeysPatch(e.target.value as KeysPatchId)}
                className="cursor-pointer bg-transparent font-semibold text-[#C9ACF7] focus:outline-none"
              >
                {KEYS_PATCHES.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#181A20] text-[#F8FAFC]">
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {onSaveStem && (
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="save-stem-bass-btn"
                aria-label="Save Bass stem"
                onClick={() => onSaveStem('bass')}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#3B9EDB]/40 bg-[#3B9EDB]/12 px-2.5 text-[11px] font-semibold text-[#67BDF2] transition hover:bg-[#3B9EDB]/22 active:scale-95"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save Bass</span>
              </button>
              <button
                type="button"
                data-testid="save-stem-keys-btn"
                aria-label="Save Piano / Keys stem"
                onClick={() => onSaveStem('keys')}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#9D6FE8]/40 bg-[#9D6FE8]/12 px-2.5 text-[11px] font-semibold text-[#C9ACF7] transition hover:bg-[#9D6FE8]/22 active:scale-95"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save Keys</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Preset Pads */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {presets.map((preset) => {
          const isActive = preset.id === activePresetId;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`preset-${preset.id}`}
              onClick={() => onSelectPreset(preset.id)}
              className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                isActive
                  ? 'border-[#A855F7] bg-[#A855F7]/15 shadow-[0_0_16px_rgba(168,85,247,0.22)]'
                  : 'border-white/[0.09] bg-[#232326] hover:border-white/25'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                  {preset.name}
                </span>
                <span
                  className={`font-lcd shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive
                      ? 'bg-[#A855F7] text-[#F8FAFC]'
                      : 'bg-[#111214] text-[#A1A1AA]'
                  }`}
                >
                  {preset.defaultSig}
                </span>
              </div>
              <div className="mt-0.5 flex w-full items-center justify-between text-[11px] text-[#A1A1AA]">
                <span className="truncate">{preset.tag}</span>
                <span className="font-lcd">{preset.bpm}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Blend, Swing, Density */}
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {/* Blend */}
        <div className="rounded-xl border border-white/[0.09] bg-[#232326] px-3 py-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Blend
            </span>
            <select
              aria-label="Blend target style"
              value={blendPresetId}
              onChange={(e) => onSelectBlendPreset(e.target.value)}
              className="max-w-[110px] truncate rounded bg-[#111214] px-1.5 py-0.5 text-[10px] font-medium text-[#E4E4E7] focus:outline-none"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#1C1C1E]">
                  {p.name}
                </option>
              ))}
            </select>
            <span className="font-lcd text-xs font-bold text-[#A855F7]">
              {blendPct}%
            </span>
          </div>
          <input
            type="range"
            aria-label="DNA Blend percentage"
            min={0}
            max={100}
            value={blendPct}
            onChange={(e) => onChangeBlendPct(Number(e.target.value))}
            className="studio-slider studio-slider-keys"
          />
        </div>

        {/* Swing */}
        <div className="rounded-xl border border-white/[0.09] bg-[#232326] px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Swing
            </span>
            <span className="font-lcd text-xs font-bold text-[#38BDF8]">
              {swing}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Swing percentage"
            min={0}
            max={100}
            value={swing}
            onChange={(e) => onChangeSwing(Number(e.target.value))}
            className="studio-slider studio-slider-bass"
          />
        </div>

        {/* Density */}
        <div className="rounded-xl border border-white/[0.09] bg-[#232326] px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Density
            </span>
            <span className="font-lcd text-xs font-bold text-[#22C55E]">
              {density}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Pattern density percentage"
            min={20}
            max={100}
            value={density}
            onChange={(e) => onChangeDensity(Number(e.target.value))}
            className="studio-slider studio-slider-accent"
          />
        </div>
      </div>

      {/* Interactive Editable Chord Picker + Quick Paste */}
      <ChordEditor
        chords={chords}
        bars={sectionBars}
        currentBar={currentBar}
        selectedBarIndex={selectedChordBar}
        onSelectBarIndex={onSelectChordBar}
        onUpdateChord={onUpdateChord}
        onApplyChordList={onApplyChordList}
      />
    </div>
  );
}
