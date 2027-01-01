import { useRef } from 'react';
import {
  AlertTriangle,
  HardDrive,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import { GROOVE_FEEL_OPTIONS, GrooveFeelId } from '../audio/humanizer';
import {
  EngineMode,
  filterPresetsForTrack,
  Sf2PresetOption,
} from '../audio/soundEngine';
import {
  formatByteSize,
  getTotalSf2Bytes,
  SF2_RAM_WARNING_BYTES,
  Sf2Metadata,
  Sf2PresetSelection,
  Sf2Slot,
  Sf2TrackSlot,
  validateSf2FileName,
} from '../storage/sf2Store';
import { RotaryDial } from './RotaryDial';

interface MixerFxRackProps {
  grooveFeel: GrooveFeelId;
  onChangeGrooveFeel: (feel: GrooveFeelId) => void;
  autoFill: boolean;
  onToggleAutoFill: () => void;
  swing: number;
  onChangeSwing: (val: number) => void;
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
  sf2PresetsBySlot: Record<Sf2Slot, Sf2PresetOption[]>;
  masterTrackPresets: Partial<Record<Sf2TrackSlot, Sf2PresetSelection | null>>;
  sf2UploadError: string | null;
  onSf2UploadError: (message: string | null) => void;
  onSelectSf2Preset: (slot: Sf2Slot, preset: Sf2PresetOption) => void;
  onSelectMasterTrackPreset: (track: Sf2TrackSlot, preset: Sf2PresetOption | null) => void;
  onPreviewSf2Slot: (slot: Sf2Slot) => void;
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
    accentClass: 'text-[#F1B65A]',
    borderClass: 'border-[#D9912A]/45',
    bgClass: 'bg-[#D9912A]/14 hover:bg-[#D9912A]/24',
    btnTestId: 'load-sf2-drums-btn',
    clearTestId: 'clear-sf2-drums-btn',
    nameTestId: 'sf2-name-drums',
  },
  {
    slot: 'bass',
    label: 'Bass .sf2',
    accentClass: 'text-[#67BDF2]',
    borderClass: 'border-[#3B9EDB]/45',
    bgClass: 'bg-[#3B9EDB]/14 hover:bg-[#3B9EDB]/24',
    btnTestId: 'load-sf2-bass-btn',
    clearTestId: 'clear-sf2-bass-btn',
    nameTestId: 'sf2-name-bass',
  },
  {
    slot: 'keys',
    label: 'Piano .sf2',
    accentClass: 'text-[#C9ACF7]',
    borderClass: 'border-[#9D6FE8]/45',
    bgClass: 'bg-[#9D6FE8]/14 hover:bg-[#9D6FE8]/24',
    btnTestId: 'load-sf2-keys-btn',
    clearTestId: 'clear-sf2-keys-btn',
    nameTestId: 'sf2-name-keys',
  },
  {
    slot: 'master',
    label: 'Master Fallback .sf2',
    accentClass: 'text-[#22C55E]',
    borderClass: 'border-[#22C55E]/40',
    bgClass: 'bg-[#22C55E]/12 hover:bg-[#22C55E]/22',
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
  swing,
  onChangeSwing,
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
  sf2PresetsBySlot,
  masterTrackPresets,
  sf2UploadError,
  onSf2UploadError,
  onSelectSf2Preset,
  onSelectMasterTrackPreset,
  onPreviewSf2Slot,
  onLoadSf2File,
  onClearSf2,
}: MixerFxRackProps) {
  const inputRefs = useRef<Partial<Record<Sf2Slot, HTMLInputElement | null>>>({});

  const totalSf2Bytes = getTotalSf2Bytes(sf2MetaBySlot);
  const totalSf2Mb = (totalSf2Bytes / (1024 * 1024)).toFixed(totalSf2Bytes > 0 ? 1 : 0);
  const showRamWarning = totalSf2Bytes > SF2_RAM_WARNING_BYTES;

  const activeFeelIndex = Math.max(
    0,
    GROOVE_FEEL_OPTIONS.findIndex((o) => o.id === grooveFeel)
  );
  const activeFeel = GROOVE_FEEL_OPTIONS[activeFeelIndex] ?? GROOVE_FEEL_OPTIONS[0];

  const fxControls = [
    {
      id: 'reverb',
      testId: 'reverb-slider',
      readoutTestId: 'reverb-readout',
      label: 'REVERB',
      value: reverb,
      onChange: onChangeReverb,
      colorClass: 'studio-slider-keys',
      textColor: 'text-[#C9ACF7]',
    },
    {
      id: 'chorus',
      testId: 'chorus-slider',
      readoutTestId: 'chorus-readout',
      label: 'CHORUS',
      value: chorus,
      onChange: onChangeChorus,
      colorClass: 'studio-slider-bass',
      textColor: 'text-[#67BDF2]',
    },
    {
      id: 'tone',
      testId: 'tone-slider',
      readoutTestId: 'tone-readout',
      label: 'TONE',
      value: tone,
      onChange: onChangeTone,
      colorClass: 'studio-slider-drums',
      textColor: 'text-[#F1B65A]',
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
      {/* Session Player Performance Header with 3 Tap-to-Edit Rotary Dials */}
      <div className="rounded-2xl border border-[#22C55E]/22 bg-[#14161B] p-3 lg:col-span-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Waves className="h-4 w-4 text-[#22C55E]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
              Session Player · Humanizer v2
            </h2>
          </div>
          <span className="font-lcd rounded border border-[#22C55E]/35 bg-[#22C55E]/10 px-2 py-0.5 text-[10px] font-bold text-[#22C55E]">
            TAP DIAL TO EDIT
          </span>
        </div>

        {/* 3 Sleek SVG Rotary Dials */}
        <div className="mb-3 grid grid-cols-3 gap-2">
          <RotaryDial
            label="Groove Feel"
            value={activeFeelIndex}
            min={0}
            max={GROOVE_FEEL_OPTIONS.length - 1}
            step={1}
            accent="#9D6FE8"
            displayValue={`±${activeFeel.maxJitterMs}`}
            subtitle={activeFeel.label}
            dialTestId="dial-groove-feel"
            readoutTestId="groove-feel-readout"
            popoverTestId="popover-groove-feel"
            decTestId="dial-groove-feel-dec"
            incTestId="dial-groove-feel-inc"
            doneTestId="dial-groove-feel-done"
            selectedOptionId={grooveFeel}
            onSelectOption={(id) => onChangeGrooveFeel(id as GrooveFeelId)}
            options={GROOVE_FEEL_OPTIONS.map((o) => ({
              id: o.id,
              label: o.label,
              caption: `±${o.maxJitterMs} ms`,
            }))}
            onChange={(idx) => {
              const opt = GROOVE_FEEL_OPTIONS[Math.round(idx)];
              if (opt) onChangeGrooveFeel(opt.id);
            }}
          />

          <RotaryDial
            label="Swing"
            value={swing}
            min={0}
            max={100}
            step={1}
            unit="%"
            accent="#3B9EDB"
            subtitle="Groove pocket"
            dialTestId="dial-swing"
            readoutTestId="swing-readout"
            sliderTestId="fx-swing-slider"
            popoverTestId="popover-swing"
            decTestId="dial-swing-dec"
            incTestId="dial-swing-inc"
            doneTestId="dial-swing-done"
            sliderClassName="studio-slider-bass"
            onChange={onChangeSwing}
          />

          <RotaryDial
            label="Humanize"
            value={humanize}
            min={0}
            max={100}
            step={1}
            unit="%"
            accent="#22C55E"
            subtitle="Timing & vel"
            dialTestId="dial-humanize"
            readoutTestId="humanize-readout"
            sliderTestId="humanize-slider"
            popoverTestId="popover-humanize"
            decTestId="dial-humanize-dec"
            incTestId="dial-humanize-inc"
            doneTestId="dial-humanize-done"
            sliderClassName="studio-slider-accent"
            onChange={onChangeHumanize}
          />
        </div>

        {/* Direct Groove Pocket Pills + Auto Fill Toggle */}
        <div
          className="mb-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-4"
          role="group"
          aria-label="Groove pocket feel presets"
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
                className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition active:scale-[0.98] ${
                  selected
                    ? 'border-[#22C55E]/80 bg-[#22C55E]/15 text-[#F8FAFC]'
                    : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:border-white/20 hover:text-white'
                }`}
              >
                <span className="truncate text-[11px] font-bold">{opt.label}</span>
                <span className="font-lcd text-[9px] opacity-80">±{opt.maxJitterMs} ms</span>
              </button>
            );
          })}

          <button
            type="button"
            data-testid="fx-auto-fill-toggle"
            aria-pressed={autoFill}
            onClick={onToggleAutoFill}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 text-[11px] font-bold transition active:scale-95 ${
              autoFill
                ? 'border-[#D9912A]/70 bg-[#D9912A]/18 text-[#F1B65A]'
                : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Fill: {autoFill ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Live Feature Indicators */}
        <div className="flex flex-wrap gap-1.5">
          {bandFeelChips.map((chip) => (
            <span
              key={chip.label}
              className={`font-lcd rounded-md border px-2 py-0.5 text-[10px] ${
                chip.active
                  ? 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#86EFAC]'
                  : 'border-white/[0.07] bg-[#0E0F12] text-[#6B7280]'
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
        <div className="rounded-2xl border border-white/[0.08] bg-[#14161B] p-3">
          <div className="mb-2 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#3B9EDB]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
              Master FX
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {fxControls.map((ctrl) => (
              <div
                key={ctrl.id}
                className="rounded-xl border border-white/[0.08] bg-[#0E0F12] px-3 py-2"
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
        <div className="rounded-2xl border border-white/[0.08] bg-[#14161B] p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#9D6FE8]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E4E4E7]">
                SoundFont Slots ({engineMode})
              </h2>
            </div>
            <span
              data-testid="sf2-total-ram"
              className={`font-lcd rounded border px-2 py-0.5 text-[10px] font-bold ${
                showRamWarning
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE]'
              }`}
            >
              Total SF2: {totalSf2Mb} MB
            </span>
          </div>

          {sf2UploadError && (
            <div
              data-testid="sf2-upload-error"
              role="alert"
              className="mb-2.5 flex items-start justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-500/12 px-3 py-2 text-[11px] text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{sf2UploadError}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss SF2 upload error"
                onClick={() => onSf2UploadError(null)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-rose-300 transition hover:bg-rose-500/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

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
              const masterMeta = sf2MetaBySlot.master;
              const masterPresets = sf2PresetsBySlot.master ?? [];
              const trackSlot = def.slot !== 'master' ? (def.slot as Sf2TrackSlot) : null;
              const usingMaster = Boolean(trackSlot && !meta && masterMeta);
              const isLoading = sf2LoadingSlot === def.slot;
              const status = sf2StatusBySlot[def.slot];
              const presets = sf2PresetsBySlot[def.slot] ?? [];
              const savedPreset = meta?.selectedPreset;
              const masterTrackOverride = trackSlot ? masterTrackPresets[trackSlot] ?? null : null;

              const presetOptions: Sf2PresetOption[] =
                presets.length > 0
                  ? presets
                  : savedPreset
                  ? [
                      {
                        bank: savedPreset.bank,
                        program: savedPreset.program,
                        name: savedPreset.name ?? `Preset ${savedPreset.program}`,
                      },
                    ]
                  : [];

              const recommendedPresets =
                usingMaster && trackSlot
                  ? filterPresetsForTrack(masterPresets, trackSlot, false)
                  : [];
              const recommendedKeys = new Set(
                recommendedPresets.map((p) => `${p.bank}:${p.program}`)
              );
              const remainingPresets =
                usingMaster && trackSlot
                  ? masterPresets.filter((p) => !recommendedKeys.has(`${p.bank}:${p.program}`))
                  : [];
              const recommendedGroupLabel =
                trackSlot === 'drums'
                  ? 'Recommended Drum Kits'
                  : trackSlot === 'bass'
                  ? 'Recommended Bass'
                  : 'Recommended Piano & Keys';

              const masterFallbackPool: Sf2PresetOption[] =
                usingMaster && masterPresets.length > 0
                  ? masterPresets
                  : usingMaster && masterTrackOverride
                  ? [
                      {
                        bank: masterTrackOverride.bank,
                        program: masterTrackOverride.program,
                        name:
                          masterTrackOverride.name ?? `Preset ${masterTrackOverride.program}`,
                      },
                    ]
                  : [];

              const selectedValue = usingMaster
                ? masterTrackOverride
                  ? `${masterTrackOverride.bank}:${masterTrackOverride.program}`
                  : ''
                : savedPreset
                ? `${savedPreset.bank}:${savedPreset.program}`
                : presetOptions.length > 0
                ? `${presetOptions[0].bank}:${presetOptions[0].program}`
                : '';

              const selectDisabled = usingMaster
                ? masterFallbackPool.length === 0
                : presetOptions.length === 0;

              const formatPresetLabel = (p: Sf2PresetOption) =>
                `B${String(p.bank).padStart(3, '0')}:P${String(p.program).padStart(
                  3,
                  '0'
                )} · ${p.name}`;

              return (
                <div
                  key={def.slot}
                  className="flex flex-col gap-1.5 rounded-xl border border-white/[0.08] bg-[#0E0F12] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold ${def.accentClass}`}>
                      {def.label}
                    </span>
                    {meta ? (
                      <span className="font-lcd rounded border border-white/[0.08] bg-[#181A20] px-1.5 py-0.5 text-[10px] text-[#E4E4E7]">
                        {formatByteSize(meta.size)}
                      </span>
                    ) : usingMaster && trackSlot ? (
                      <span
                        data-testid={`sf2-using-master-${trackSlot}`}
                        className="font-lcd rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300"
                      >
                        Using Master
                      </span>
                    ) : null}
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
                        if (file) {
                          const check = validateSf2FileName(file.name);
                          if (!check.ok) {
                            onSf2UploadError(check.error ?? 'Unsupported SoundFont file.');
                          } else {
                            onSf2UploadError(null);
                            onLoadSf2File(file, def.slot);
                          }
                        }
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
                    <button
                      type="button"
                      data-testid={`sf2-preview-${def.slot}`}
                      aria-label={`Preview ${def.label}`}
                      onClick={() => onPreviewSf2Slot(def.slot)}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-[#181A20] px-2.5 text-[11px] font-semibold text-[#E4E4E7] transition hover:border-white/25 hover:text-white active:scale-95"
                    >
                      <Volume2 className={`h-3.5 w-3.5 shrink-0 ${def.accentClass}`} />
                      <span>Preview</span>
                    </button>
                    {meta && (
                      <button
                        type="button"
                        data-testid={def.clearTestId}
                        onClick={() => onClearSf2(def.slot)}
                        aria-label={`Clear ${def.label}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/[0.08] bg-[#181A20] px-2 text-rose-300 transition hover:border-rose-500/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Preset / Bank selector */}
                  <div className="flex items-center gap-1.5">
                    <select
                      data-testid={`sf2-preset-select-${def.slot}`}
                      aria-label={`${def.label} preset and bank`}
                      value={selectedValue}
                      disabled={selectDisabled}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (usingMaster && trackSlot) {
                          if (!val) {
                            onSelectMasterTrackPreset(trackSlot, null);
                            return;
                          }
                          const [bankStr, progStr] = val.split(':');
                          const bank = Number(bankStr);
                          const program = Number(progStr);
                          const found = masterFallbackPool.find(
                            (p) => p.bank === bank && p.program === program
                          );
                          if (found) onSelectMasterTrackPreset(trackSlot, found);
                          return;
                        }
                        const [bankStr, progStr] = val.split(':');
                        const bank = Number(bankStr);
                        const program = Number(progStr);
                        const found = presetOptions.find(
                          (p) => p.bank === bank && p.program === program
                        );
                        if (found) onSelectSf2Preset(def.slot, found);
                      }}
                      className="font-lcd min-h-[44px] w-full min-w-0 rounded-lg border border-white/[0.08] bg-[#14161B] px-2 text-[11px] text-[#E4E4E7] outline-none transition focus:border-white/30 disabled:opacity-55"
                    >
                      {usingMaster && trackSlot ? (
                        masterFallbackPool.length === 0 ? (
                          <option value="">
                            {trackSlot === 'drums'
                              ? 'Auto (Standard Kit)'
                              : 'Auto (Follow Board)'}
                          </option>
                        ) : (
                          <>
                            <option value="" className="bg-[#14161B] text-[#F8FAFC]">
                              {trackSlot === 'drums'
                                ? 'Auto (Standard Kit)'
                                : 'Auto (Follow Board)'}
                            </option>
                            {recommendedPresets.length > 0 ? (
                              <optgroup label={recommendedGroupLabel}>
                                {recommendedPresets.map((p) => (
                                  <option
                                    key={`rec-${p.bank}:${p.program}`}
                                    value={`${p.bank}:${p.program}`}
                                    className="bg-[#14161B] text-[#F8FAFC]"
                                  >
                                    {formatPresetLabel(p)}
                                  </option>
                                ))}
                              </optgroup>
                            ) : (
                              masterFallbackPool.map((p) => (
                                <option
                                  key={`${p.bank}:${p.program}`}
                                  value={`${p.bank}:${p.program}`}
                                  className="bg-[#14161B] text-[#F8FAFC]"
                                >
                                  {formatPresetLabel(p)}
                                </option>
                              ))
                            )}
                            {remainingPresets.length > 0 && (
                              <optgroup label="All Presets">
                                {remainingPresets.map((p) => (
                                  <option
                                    key={`all-${p.bank}:${p.program}`}
                                    value={`${p.bank}:${p.program}`}
                                    className="bg-[#14161B] text-[#F8FAFC]"
                                  >
                                    {formatPresetLabel(p)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        )
                      ) : presetOptions.length === 0 ? (
                        <option value="">Built-in fallback</option>
                      ) : (
                        presetOptions.map((p) => (
                          <option
                            key={`${p.bank}:${p.program}`}
                            value={`${p.bank}:${p.program}`}
                            className="bg-[#14161B] text-[#F8FAFC]"
                          >
                            {formatPresetLabel(p)}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span
                      data-testid={def.nameTestId}
                      className="font-lcd truncate text-[#9BA1AE]"
                    >
                      {meta
                        ? meta.name
                        : usingMaster && masterMeta
                        ? `Using Master · ${masterMeta.name}`
                        : def.slot === 'master'
                        ? 'Fallback if slot empty'
                        : 'Built-in fallback'}
                    </span>
                    {status && (
                      <span className="font-lcd shrink-0 text-[#22C55E]">{status}</span>
                    )}
                  </div>
                  {def.slot === 'master' && (
                    <p className="text-[10px] leading-snug text-[#717887]">
                      Shared across Drums, Bass &amp; Piano unless a dedicated .sf2 is loaded.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
