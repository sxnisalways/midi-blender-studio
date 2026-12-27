import { useRef } from 'react';
import {
  AlertTriangle,
  HardDrive,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Waves,
} from 'lucide-react';
import { GROOVE_FEEL_OPTIONS, GrooveFeelId } from '../audio/humanizer';
import type { EngineMode } from '../audio/soundEngine';
import {
  formatByteSize,
  getTotalSf2Bytes,
  SF2_RAM_WARNING_BYTES,
  Sf2Metadata,
  Sf2Slot,
} from '../storage/sf2Store';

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
  sf2MetaBySlot: Record<Sf2Slot, Sf2Metadata | null>;
  sf2LoadingSlot: Sf2Slot | null;
  sf2StatusBySlot: Partial<Record<Sf2Slot, string>>;
  onLoadSf2File: (file: File, slot: Sf2Slot) => void;
  onClearSf2: (slot: Sf2Slot) => void;
}

const SF2_SLOT_DEFS: Array<{
  slot: Sf2Slot;
  label: string;
  accentClass: string;
  borderClass: string;
  bgClass: string;
  btnTestId: string;
  clearTestId: string;
  nameTestId: string;
}> = [
  {
    slot: 'drums',
    label: 'Drums .sf2',
    accentClass: 'text-[#FBBF24]',
    borderClass: 'border-[#F59E0B]/50',
    bgClass: 'bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25',
    btnTestId: 'load-sf2-drums-btn',
    clearTestId: 'clear-sf2-drums-btn',
    nameTestId: 'sf2-name-drums',
  },
  {
    slot: 'bass',
    label: 'Bass .sf2',
    accentClass: 'text-[#7DD3FC]',
    borderClass: 'border-[#38BDF8]/50',
    bgClass: 'bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25',
    btnTestId: 'load-sf2-bass-btn',
    clearTestId: 'clear-sf2-bass-btn',
    nameTestId: 'sf2-name-bass',
  },
  {
    slot: 'keys',
    label: 'Piano .sf2',
    accentClass: 'text-[#D8B4FE]',
    borderClass: 'border-[#A855F7]/50',
    bgClass: 'bg-[#A855F7]/15 hover:bg-[#A855F7]/25',
    btnTestId: 'load-sf2-keys-btn',
    clearTestId: 'clear-sf2-keys-btn',
    nameTestId: 'sf2-name-keys',
  },
  {
    slot: 'master',
    label: 'Master Fallback .sf2',
    accentClass: 'text-[#22C55E]',
    borderClass: 'border-[#22C55E]/40',
    bgClass: 'bg-[#22C55E]/10 hover:bg-[#22C55E]/20',
    btnTestId: 'load-sf2-btn',
    clearTestId: 'clear-sf2-btn',
    nameTestId: 'sf2-name',
  },
];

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
  sf2MetaBySlot,
  sf2LoadingSlot,
  sf2StatusBySlot,
  onLoadSf2File,
  onClearSf2,
}: MixerFxRackProps) {
  const inputRefs = useRef<Partial<Record<Sf2Slot, HTMLInputElement | null>>>({});

  const totalSf2Bytes = getTotalSf2Bytes(sf2MetaBySlot);
  const totalSf2Mb = (totalSf2Bytes / (1024 * 1024)).toFixed(totalSf2Bytes > 0 ? 1 : 0);
  const showRamWarning = totalSf2Bytes > SF2_RAM_WARNING_BYTES;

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

      {/* Master FX & Per-Track SoundFont (.SF2) Slots */}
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

        {/* Per-Track SoundFont (.SF2) Slots + iPad Safari RAM Guard */}
        <div className="rounded-xl border border-white/[0.09] bg-[#232326] p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#A855F7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
                SoundFont Slots ({engineMode})
              </h2>
            </div>
            <span
              data-testid="sf2-total-ram"
              className={`font-lcd rounded border px-2 py-0.5 text-[10px] font-bold ${
                showRamWarning
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA]'
              }`}
            >
              Total SF2: {totalSf2Mb} MB
            </span>
          </div>

          {showRamWarning && (
            <div
              data-testid="sf2-ram-warning"
              role="status"
              className="mb-2.5 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Loaded SoundFonts exceed 200 MB. On iPad Safari, heavy audio memory may
                cause tabs to reload during long sessions.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SF2_SLOT_DEFS.map((def) => {
              const meta = sf2MetaBySlot[def.slot];
              const isLoading = sf2LoadingSlot === def.slot;
              const status = sf2StatusBySlot[def.slot];

              return (
                <div
                  key={def.slot}
                  className="flex flex-col gap-1.5 rounded-xl border border-white/[0.09] bg-[#111214] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold ${def.accentClass}`}>
                      {def.label}
                    </span>
                    {meta && (
                      <span className="font-lcd rounded border border-white/[0.09] bg-[#1C1C1E] px-1.5 py-0.5 text-[10px] text-[#E4E4E7]">
                        {formatByteSize(meta.size)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={(el) => {
                        inputRefs.current[def.slot] = el;
                      }}
                      type="file"
                      accept=".sf2,.sf3"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onLoadSf2File(file, def.slot);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      data-testid={def.btnTestId}
                      disabled={isLoading}
                      onClick={() => inputRefs.current[def.slot]?.click()}
                      className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold text-[#F8FAFC] transition disabled:opacity-50 ${def.borderClass} ${def.bgClass}`}
                    >
                      <Upload className={`h-3.5 w-3.5 shrink-0 ${def.accentClass}`} />
                      <span>{isLoading ? 'Loading…' : 'Load'}</span>
                    </button>
                    {meta && (
                      <button
                        type="button"
                        data-testid={def.clearTestId}
                        onClick={() => onClearSf2(def.slot)}
                        aria-label={`Clear ${def.label}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/[0.09] bg-[#1C1C1E] px-2 text-rose-300 transition hover:border-rose-500/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span
                      data-testid={def.nameTestId}
                      className="font-lcd truncate text-[#A1A1AA]"
                    >
                      {meta
                        ? meta.name
                        : def.slot === 'master'
                        ? 'Fallback if slot empty'
                        : 'Built-in fallback'}
                    </span>
                    {status && (
                      <span className="font-lcd shrink-0 text-[#22C55E]">{status}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
