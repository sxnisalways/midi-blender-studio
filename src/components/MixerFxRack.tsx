import { useRef } from 'react';
import { HardDrive, Sliders, Trash2, Upload, Volume2 } from 'lucide-react';
import {
  BASS_PATCHES,
  BassPatchId,
  KEYS_PATCHES,
  KeysPatchId,
} from '../data/styleDna';
import type { EngineMode } from '../audio/soundEngine';
import type { TrackId, TrackMixerState } from '../midi/patternEngine';
import { formatByteSize, Sf2Metadata } from '../storage/sf2Store';

interface MixerFxRackProps {
  mixer: Record<TrackId, TrackMixerState>;
  onChangeTrackMixer: (track: TrackId, patch: Partial<TrackMixerState>) => void;
  bassPatch: BassPatchId;
  onChangeBassPatch: (patch: BassPatchId) => void;
  keysPatch: KeysPatchId;
  onChangeKeysPatch: (patch: KeysPatchId) => void;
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
  mixer,
  onChangeTrackMixer,
  bassPatch,
  onChangeBassPatch,
  keysPatch,
  onChangeKeysPatch,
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

  const channels: {
    id: TrackId;
    title: string;
    channelLabel: string;
    patchControl?: React.ReactNode;
  }[] = [
    {
      id: 'drums',
      title: 'DRUMS',
      channelLabel: 'CH 10',
      patchControl: (
        <div className="font-lcd flex min-h-[44px] items-center rounded-xl border studio-border bg-[#090C14] px-3 text-xs text-[#94A3B8]">
          {engineMode === 'SF2' ? 'SF2 Drum Kit' : 'Multi-Sample Kit'}
        </div>
      ),
    },
    {
      id: 'bass',
      title: 'BASS',
      channelLabel: 'CH 01',
      patchControl: (
        <select
          aria-label="Bass instrument patch"
          value={bassPatch}
          onChange={(e) => onChangeBassPatch(e.target.value as BassPatchId)}
          className="min-h-[44px] w-full rounded-xl border studio-border bg-[#090C14] px-2.5 text-xs font-medium text-[#F8FAFC] focus:border-[#7C3AED] focus:outline-none"
        >
          {BASS_PATCHES.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#0F172A]">
              {p.label}
            </option>
          ))}
        </select>
      ),
    },
    {
      id: 'keys',
      title: 'KEYS / GTR',
      channelLabel: 'CH 02',
      patchControl: (
        <select
          aria-label="Keys or guitar instrument patch"
          value={keysPatch}
          onChange={(e) => onChangeKeysPatch(e.target.value as KeysPatchId)}
          className="min-h-[44px] w-full rounded-xl border studio-border bg-[#090C14] px-2.5 text-xs font-medium text-[#F8FAFC] focus:border-[#7C3AED] focus:outline-none"
        >
          {KEYS_PATCHES.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#0F172A]">
              {p.label}
            </option>
          ))}
        </select>
      ),
    },
  ];

  const fxControls = [
    {
      id: 'humanize',
      testId: 'humanize-slider',
      readoutTestId: 'humanize-readout',
      label: 'HUMANIZE',
      value: humanize,
      onChange: onChangeHumanize,
      colorClass: 'studio-slider-accent',
      textColor: 'text-[#22C55E]',
    },
    {
      id: 'reverb',
      testId: 'reverb-slider',
      readoutTestId: 'reverb-readout',
      label: 'REVERB',
      value: reverb,
      onChange: onChangeReverb,
      colorClass: '',
      textColor: 'text-[#C4B5FD]',
    },
    {
      id: 'chorus',
      testId: 'chorus-slider',
      readoutTestId: 'chorus-readout',
      label: 'CHORUS',
      value: chorus,
      onChange: onChangeChorus,
      colorClass: 'studio-slider-secondary',
      textColor: 'text-[#A5B4FC]',
    },
    {
      id: 'tone',
      testId: 'tone-slider',
      readoutTestId: 'tone-readout',
      label: 'TONE',
      value: tone,
      onChange: onChangeTone,
      colorClass: '',
      textColor: 'text-[#F8FAFC]',
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Mixer & SF2 Loader */}
      <div className="rounded-2xl border studio-border bg-[#0F172A] p-3 sm:p-4 lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-[#6366F1]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
              Mixer &amp; SoundFont
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#7C3AED]/50 bg-[#7C3AED]/15 px-3 text-xs font-semibold text-[#F8FAFC] transition hover:bg-[#7C3AED]/25 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[#C4B5FD]" />
              <span>{sf2Loading ? 'Loading…' : 'Load .sf2 SoundFont'}</span>
            </button>

            {sf2Meta && (
              <button
                type="button"
                data-testid="clear-sf2-btn"
                onClick={onClearSf2}
                aria-label="Clear loaded SoundFont"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border studio-border bg-[#151C2F] px-3 text-xs font-medium text-rose-300 transition hover:border-rose-500/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Active SF2 Readout */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border studio-border bg-[#090C14] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <HardDrive className="h-4 w-4 shrink-0 text-[#94A3B8]" />
            <span
              data-testid="sf2-name"
              className="font-lcd truncate text-xs text-[#CBD5E1]"
            >
              {sf2Meta
                ? `${sf2Meta.name} (${formatByteSize(sf2Meta.size)})`
                : 'Built-in Fallback (IndexedDB Ready)'}
            </span>
          </div>
          {sf2Status && (
            <span className="font-lcd text-[10px] text-[#22C55E]">{sf2Status}</span>
          )}
        </div>

        {/* 3 Channel Strips */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {channels.map((ch) => {
            const state = mixer[ch.id];
            return (
              <div
                key={ch.id}
                className="flex flex-col gap-2 rounded-xl border studio-border bg-[#151C2F] p-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wide text-[#F8FAFC]">
                    {ch.title}
                  </span>
                  <span className="font-lcd text-[10px] text-[#94A3B8]">
                    {ch.channelLabel}
                  </span>
                </div>

                {ch.patchControl}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Mute ${ch.title}`}
                    aria-pressed={state.muted}
                    onClick={() => onChangeTrackMixer(ch.id, { muted: !state.muted })}
                    className={`font-lcd min-h-[44px] flex-1 rounded-xl border text-xs font-bold transition ${
                      state.muted
                        ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                        : 'studio-border bg-[#090C14] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    aria-label={`Solo ${ch.title}`}
                    aria-pressed={state.solo}
                    onClick={() => onChangeTrackMixer(ch.id, { solo: !state.solo })}
                    className={`font-lcd min-h-[44px] flex-1 rounded-xl border text-xs font-bold transition ${
                      state.solo
                        ? 'border-[#22C55E]/70 bg-[#22C55E]/20 text-[#22C55E]'
                        : 'studio-border bg-[#090C14] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    S
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
                    <span>VOL</span>
                    <span className="font-lcd font-bold text-[#F8FAFC]">
                      {state.volume}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={`${ch.title} volume`}
                    min={0}
                    max={100}
                    value={state.volume}
                    onChange={(e) =>
                      onChangeTrackMixer(ch.id, { volume: Number(e.target.value) })
                    }
                    className="studio-slider"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Real-time FX & Humanizer Rack */}
      <div className="rounded-2xl border studio-border bg-[#0F172A] p-3 sm:p-4 lg:col-span-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#7C3AED]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
              Groove &amp; FX Rack
            </h2>
          </div>
          <span className="font-lcd text-[10px] text-[#22C55E]">
            AUDIO + MIDI PARITY
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {fxControls.map((ctrl) => (
            <div
              key={ctrl.id}
              className={`rounded-xl border p-3 ${
                ctrl.id === 'humanize'
                  ? 'border-[#22C55E]/35 bg-[#151C2F]'
                  : 'studio-border bg-[#151C2F]'
              }`}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-[#CBD5E1]">
                  {ctrl.label}
                </span>
                <span
                  data-testid={ctrl.readoutTestId}
                  className={`font-lcd text-sm font-bold ${ctrl.textColor}`}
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
    </section>
  );
}
