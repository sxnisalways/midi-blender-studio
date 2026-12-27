import { useRef } from 'react';
import { HardDrive, Sliders, Sparkles, Trash2, Upload, Waves } from 'lucide-react';
import { GROOVE_FEEL_OPTIONS, GrooveFeelId } from '../audio/humanizer';
import type { EngineMode } from '../audio/soundEngine';
import { formatByteSize, Sf2Metadata } from '../storage/sf2Store';

interface MixerFxRackProps {
  grooveFeel: GrooveFeelId;
  onChangeGrooveFeel: (feel: GrooveFeelId) => void;
  autoFill: boolean;
  onToggleAutoFill: () => void;
  humanize: number;
  onChangeHumanize: (val: number) => void;
  reverb: number;
  onChangeReverb: (val: number) => void;
  chorus: number;
  onChangeChorus: (val: number) => void;
  tone: number;
  onChangeTone: (val: number) => void;
  engineMode: EngineMode;
  sf2Meta: Sf2Metadata | null;
  sf2Loading: boolean;
  sf2Status: string | null;
  onLoadSf2File: (file: File) => void;
  onClearSf2: () => void;
}

export function MixerFxRack({
  grooveFeel,
  onChangeGrooveFeel,
  autoFill,
  onToggleAutoFill,
  humanize,
  onChangeHumanize,
  reverb,
  onChangeReverb,
  chorus,
  onChangeChorus,
  tone,
  onChangeTone,
  engineMode,
  sf2Meta,
  sf2Loading,
  sf2Status,
  onLoadSf2File,
  onClearSf2,
}: MixerFxRackProps) {
  const sf2InputRef = useRef<HTMLInputElement | null>(null);

  const fxControls = [
    {
      id: 'reverb',
      testId: 'reverb-slider',
      readoutTestId: 'reverb-readout',
      label: 'REVERB',
      value: reverb,
      onChange: onChangeReverb,
      colorClass: 'studio-slider-keys',
      textColor: 'text-[#D8B4FE]',
    },
    {
      id: 'chorus',
      testId: 'chorus-slider',
      readoutTestId: 'chorus-readout',
      label: 'CHORUS',
      value: chorus,
      onChange: onChangeChorus,
      colorClass: 'studio-slider-bass',
      textColor: 'text-[#7DD3FC]',
    },
    {
      id: 'tone',
      testId: 'tone-slider',
      readoutTestId: 'tone-readout',
      label: 'TONE',
      value: tone,
      onChange: onChangeTone,
      colorClass: 'studio-slider-drums',
      textColor: 'text-[#FBBF24]',
    },
  ];

  const bandFeelChips = [
    { label: 'Voice Leading', active: true },
    { label: 'Ghost Notes', active: humanize > 0 },
    { label: 'Down/Up Strum', active: humanize > 0 },
    { label: 'Bass Passing Note', active: humanize >= 35 },
    { label: 'Bar 4 Auto Fill', active: autoFill && humanize > 0 },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Humanizer v2 — Band Feel Engine */}
      <div className="rounded-xl border border-[#22C55E]/25 bg-[#232326] p-3 lg:col-span-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Waves className="h-4 w-4 text-[#22C55E]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
              Humanizer v2 · Band Feel Engine
            </h2>
          </div>
          <span className="font-lcd rounded border border-[#22C55E]/40 bg-[#22C55E]/10 px-2 py-0.5 text-[10px] font-bold text-[#22C55E]">
            AUDIO + MIDI PARITY
          </span>
        </div>

        {/* Groove Pocket Profiles */}
        <div
          className="mb-3 grid grid-cols-1 gap-1.5 sm:grid-cols-3"
          role="group"
          aria-label="Groove pocket feel"
        >
          {GROOVE_FEEL_OPTIONS.map((opt) => {
            const selected = grooveFeel === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`feel-${opt.id}`}
                aria-pressed={selected}
                onClick={() => onChangeGrooveFeel(opt.id)}
                className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-2.5 py-2 text-left transition active:scale-[0.98] ${
                  selected
                    ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#F8FAFC]'
                    : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA] hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="text-xs font-bold">{opt.label}</span>
                <span className="font-lcd text-[10px] opacity-80">±{opt.maxJitterMs} ms</span>
              </button>
            );
          })}
        </div>

        {/* Humanize Amount + Auto Fill */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="rounded-xl border border-white/[0.09] bg-[#111214] px-3 py-2 sm:col-span-8">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-[#E4E4E7]">
                HUMANIZE AMOUNT
              </span>
              <span
                data-testid="humanize-readout"
                className="font-lcd text-sm font-bold text-[#22C55E]"
              >
                {humanize}%
              </span>
            </div>
            <input
              type="range"
              data-testid="humanize-slider"
              aria-label="HUMANIZE"
              min={0}
              max={100}
              value={humanize}
              onChange={(e) => onChangeHumanize(Number(e.target.value))}
              className="studio-slider studio-slider-accent"
            />
          </div>

          <div className="flex items-stretch sm:col-span-4">
            <button
              type="button"
              data-testid="fx-auto-fill-toggle"
              aria-pressed={autoFill}
              onClick={onToggleAutoFill}
              className={`flex min-h-[44px] w-full flex-col items-center justify-center gap-1 rounded-xl border px-2 text-xs font-bold transition active:scale-95 ${
                autoFill
                  ? 'border-[#F59E0B]/70 bg-[#F59E0B]/20 text-[#FBBF24]'
                  : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA]'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>Auto Fill: {autoFill ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Live Feature Indicators */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {bandFeelChips.map((chip) => (
            <span
              key={chip.label}
              className={`font-lcd rounded-md border px-2 py-0.5 text-[10px] ${
                chip.active
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#86EFAC]'
                  : 'border-white/[0.08] bg-[#111214] text-[#71717A]'
              }`}
            >
              {chip.active ? '● ' : '○ '}
              {chip.label}
            </span>
          ))}
        </div>
      </div>

      {/* Master FX & SoundFont (.SF2) */}
      <div className="flex flex-col gap-3 lg:col-span-6">
        {/* Master FX */}
        <div className="rounded-xl border border-white/[0.09] bg-[#232326] p-3">
          <div className="mb-2 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
              Master FX
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {fxControls.map((ctrl) => (
              <div
                key={ctrl.id}
                className="rounded-xl border border-white/[0.09] bg-[#111214] px-3 py-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider text-[#E4E4E7]">
                    {ctrl.label}
                  </span>
                  <span
                    data-testid={ctrl.readoutTestId}
                    className={`font-lcd text-xs font-bold ${ctrl.textColor}`}
                  >
                    {ctrl.value}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid={ctrl.testId}
                  aria-label={ctrl.label}
                  min={0}
                  max={100}
                  value={ctrl.value}
                  onChange={(e) => ctrl.onChange(Number(e.target.value))}
                  className={`studio-slider ${ctrl.colorClass}`}
                />
              </div>
            ))}
          </div>
        </div>

        {/* SoundFont (.SF2) Storage */}
        <div className="rounded-xl border border-white/[0.09] bg-[#232326] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#A855F7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
                SoundFont Engine ({engineMode})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={sf2InputRef}
                type="file"
                accept=".sf2,.sf3"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onLoadSf2File(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                data-testid="load-sf2-btn"
                disabled={sf2Loading}
                onClick={() => sf2InputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#A855F7]/60 bg-[#A855F7]/20 px-3 text-xs font-semibold text-[#F8FAFC] transition hover:bg-[#A855F7]/30 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-[#D8B4FE]" />
                <span>{sf2Loading ? 'Loading…' : 'Load .sf2 SoundFont'}</span>
              </button>

              {sf2Meta && (
                <button
                  type="button"
                  data-testid="clear-sf2-btn"
                  onClick={onClearSf2}
                  aria-label="Clear loaded SoundFont"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#111214] px-3 text-xs font-medium text-rose-300 transition hover:border-rose-500/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.09] bg-[#111214] px-3 py-2">
            <span
              data-testid="sf2-name"
              className="font-lcd truncate text-xs text-[#E4E4E7]"
            >
              {sf2Meta
                ? `${sf2Meta.name} (${formatByteSize(sf2Meta.size)})`
                : 'Built-in Multi-Sample Fallback (IndexedDB Ready)'}
            </span>
            {sf2Status && (
              <span className="font-lcd text-[10px] text-[#22C55E]">{sf2Status}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
