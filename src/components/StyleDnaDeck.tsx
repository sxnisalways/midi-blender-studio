import { useRef } from 'react';
import { FileDown, FileUp, Sparkles } from 'lucide-react';
import { StyleDnaPack } from '../data/styleDna';

interface StyleDnaDeckProps {
  presets: StyleDnaPack[];
  activePresetId: string;
  blendPresetId: string;
  blendPct: number;
  swing: number;
  density: number;
  chords: string[];
  currentBar: number;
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
  currentBar,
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
  const activeChordIdx = currentBar % Math.max(1, chords.length);

  return (
    <section className="rounded-2xl border studio-border bg-[#0F172A] p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#7C3AED]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            Style DNA &amp; Chords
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
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border studio-border bg-[#151C2F] px-3 text-xs font-medium text-[#F8FAFC] transition hover:border-[#6366F1]/60"
          >
            <FileUp className="h-3.5 w-3.5 text-[#6366F1]" />
            <span>Import DNA</span>
          </button>

          <button
            type="button"
            onClick={onExportDna}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border studio-border bg-[#151C2F] px-3 text-xs font-medium text-[#F8FAFC] transition hover:border-[#7C3AED]/60"
          >
            <FileDown className="h-3.5 w-3.5 text-[#7C3AED]" />
            <span>Export DNA</span>
          </button>
        </div>
      </div>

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
                  ? 'border-[#7C3AED] bg-[#7C3AED]/15 shadow-[0_0_16px_rgba(124,58,237,0.25)]'
                  : 'studio-border bg-[#151C2F] hover:border-[#6366F1]/40'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                  {preset.name}
                </span>
                <span
                  className={`font-lcd shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive
                      ? 'bg-[#7C3AED] text-[#F8FAFC]'
                      : 'bg-[#090C14] text-[#94A3B8]'
                  }`}
                >
                  {preset.defaultSig}
                </span>
              </div>
              <div className="mt-0.5 flex w-full items-center justify-between text-[11px] text-[#94A3B8]">
                <span className="truncate">{preset.tag}</span>
                <span className="font-lcd">{preset.bpm}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Blend, Swing, Density + Chord Strip */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:col-span-8">
          {/* Blend */}
          <div className="rounded-xl border studio-border bg-[#151C2F] px-3 py-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Blend
              </span>
              <select
                aria-label="Blend target style"
                value={blendPresetId}
                onChange={(e) => onSelectBlendPreset(e.target.value)}
                className="max-w-[110px] truncate rounded bg-[#090C14] px-1.5 py-0.5 text-[10px] font-medium text-[#CBD5E1] focus:outline-none"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#0F172A]">
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="font-lcd text-xs font-bold text-[#7C3AED]">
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
              className="studio-slider"
            />
          </div>

          {/* Swing */}
          <div className="rounded-xl border studio-border bg-[#151C2F] px-3 py-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Swing
              </span>
              <span className="font-lcd text-xs font-bold text-[#6366F1]">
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
              className="studio-slider studio-slider-secondary"
            />
          </div>

          {/* Density */}
          <div className="rounded-xl border studio-border bg-[#151C2F] px-3 py-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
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

        {/* 4-Bar Chord Progression Strip */}
        <div className="flex flex-col justify-center rounded-xl border studio-border bg-[#090C14] p-2 lg:col-span-4">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Progression
            </span>
            <span className="font-lcd text-[10px] text-[#94A3B8]">
              {chords.length} BARS
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {chords.slice(0, 4).map((chord, idx) => {
              const active = idx === activeChordIdx;
              return (
                <div
                  key={`${chord}-${idx}`}
                  className={`font-lcd flex min-h-[44px] items-center justify-center rounded-lg border px-1 text-center text-xs font-bold transition ${
                    active
                      ? 'border-[#22C55E]/70 bg-[#22C55E]/15 text-[#22C55E] shadow-[0_0_12px_rgba(34,197,94,0.2)]'
                      : 'studio-border bg-[#151C2F] text-[#CBD5E1]'
                  }`}
                >
                  {chord}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
