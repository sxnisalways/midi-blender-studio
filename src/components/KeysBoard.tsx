import { useMemo, useState } from 'react';
import { BookmarkPlus, Minus, Piano, Plus, RotateCcw, Sparkles } from 'lucide-react';
import {
  KEYS_PATCHES,
  KEYS_STYLE_PROFILES,
  KEYS_TENSION_OPTIONS,
  KeysPatchId,
  KeysStyleId,
  KeysTensionLevel,
  MusicalKey,
  parseRomanChord,
} from '../data/styleDna';

export type KeysBoardMode = 'smart' | 'piano';

interface KeysBoardProps {
  musicalKey: MusicalKey;
  chords: string[];
  keysStyle: KeysStyleId;
  keysPatch: KeysPatchId;
  keysTension: KeysTensionLevel;
  keysAutoFill: boolean;
  stepsPerBar: 12 | 16;
  activeStepMask: number[];
  hasCustomMask: boolean;
  currentStep?: number;
  isPlaying?: boolean;
  onSelectKeysStyle: (style: KeysStyleId) => void;
  onChangeKeysPatch: (patch: KeysPatchId) => void;
  onChangeKeysTension: (level: KeysTensionLevel) => void;
  onToggleKeysAutoFill: () => void;
  onToggleRhythmStep: (stepIndex: number) => void;
  onResetRhythmMask: () => void;
  onTriggerNote: (midiNote: number, velocity?: number, durationMs?: number) => void;
  onTriggerChord: (midiNotes: number[], velocity?: number, durationMs?: number) => void;
  onSaveStem: () => void;
}

const WHITE_KEY_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK_KEY_SPECS: { offset: number; afterWhiteIndex: number }[] = [
  { offset: 1, afterWhiteIndex: 0 },
  { offset: 3, afterWhiteIndex: 1 },
  { offset: 6, afterWhiteIndex: 3 },
  { offset: 8, afterWhiteIndex: 4 },
  { offset: 10, afterWhiteIndex: 5 },
];

const DIATONIC_ROMANS = ['Imaj7', 'iim7', 'iiim7', 'IVmaj7', 'V7', 'vim7'];

export function KeysBoard({
  musicalKey,
  chords,
  keysStyle,
  keysPatch,
  keysTension,
  keysAutoFill,
  stepsPerBar,
  activeStepMask,
  hasCustomMask,
  currentStep = 0,
  isPlaying = false,
  onSelectKeysStyle,
  onChangeKeysPatch,
  onChangeKeysTension,
  onToggleKeysAutoFill,
  onToggleRhythmStep,
  onResetRhythmMask,
  onTriggerNote,
  onTriggerChord,
  onSaveStem,
}: KeysBoardProps) {
  const [mode, setMode] = useState<KeysBoardMode>('smart');
  const [octave, setOctave] = useState<number>(3); // C3–C5 default (range 2..4 -> C2..C6)
  const [activeMidi, setActiveMidi] = useState<number | null>(null);
  const [activePad, setActivePad] = useState<string | null>(null);

  const sectionChordPads = useMemo(() => {
    const unique: string[] = [];
    for (const c of chords) {
      const trimmed = c.trim();
      if (trimmed && !unique.includes(trimmed)) unique.push(trimmed);
    }
    return unique.slice(0, 4).map((symbol) => ({
      symbol,
      parsed: parseRomanChord(symbol, musicalKey),
      source: 'Section' as const,
    }));
  }, [chords, musicalKey]);

  const diatonicPads = useMemo(
    () =>
      DIATONIC_ROMANS.map((roman) => ({
        symbol: roman,
        parsed: parseRomanChord(roman, musicalKey),
        source: `Key ${musicalKey}` as const,
      })),
    [musicalKey]
  );

  // 2-octave piano layout starting at C{octave} (MIDI = (octave + 1) * 12)
  const baseMidi = (octave + 1) * 12;
  const whiteKeys = useMemo(() => {
    const keys: { midi: number; label: string; isC: boolean }[] = [];
    for (let o = 0; o < 2; o++) {
      for (const off of WHITE_KEY_OFFSETS) {
        const midi = baseMidi + o * 12 + off;
        const octNum = Math.floor(midi / 12) - 1;
        keys.push({
          midi,
          label: `${NOTE_NAMES[off]}${octNum}`,
          isC: off === 0,
        });
      }
    }
    // Include top C to complete the 2-octave span cleanly
    const topMidi = baseMidi + 24;
    keys.push({ midi: topMidi, label: `C${Math.floor(topMidi / 12) - 1}`, isC: true });
    return keys;
  }, [baseMidi]);

  const blackKeys = useMemo(() => {
    const keys: { midi: number; leftPct: number }[] = [];
    const totalWhites = whiteKeys.length; // 15 white keys (C..C..C)
    const whiteWidthPct = 100 / totalWhites;
    for (let o = 0; o < 2; o++) {
      for (const spec of BLACK_KEY_SPECS) {
        const midi = baseMidi + o * 12 + spec.offset;
        const whitePos = o * 7 + spec.afterWhiteIndex + 1;
        keys.push({
          midi,
          leftPct: whitePos * whiteWidthPct,
        });
      }
    }
    return keys;
  }, [baseMidi, whiteKeys.length]);

  const handlePressChord = (id: string, voicingMidi: number[]) => {
    setActivePad(id);
    onTriggerChord(voicingMidi, 92, 720);
    window.setTimeout(() => setActivePad((prev) => (prev === id ? null : prev)), 220);
  };

  const handlePressPianoKey = (midi: number) => {
    setActiveMidi(midi);
    onTriggerNote(midi, 96, 520);
    window.setTimeout(() => setActiveMidi((prev) => (prev === midi ? null : prev)), 180);
  };

  return (
    <div data-testid="keys-board" className="flex flex-col gap-3">
      {/* Header + Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Piano className="h-4 w-4 text-[#9D6FE8]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9BA1AE]">
            Keys Board
          </h2>
          <div
            role="group"
            aria-label="Keys board mode"
            className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#0E0F12] p-0.5"
          >
            <button
              type="button"
              data-testid="keys-mode-smart"
              aria-pressed={mode === 'smart'}
              onClick={() => setMode('smart')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                mode === 'smart'
                  ? 'bg-[#9D6FE8] text-[#0E0F12]'
                  : 'text-[#9BA1AE] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Smart Chords</span>
            </button>
            <button
              type="button"
              data-testid="keys-mode-piano"
              aria-pressed={mode === 'piano'}
              onClick={() => setMode('piano')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                mode === 'piano'
                  ? 'bg-[#9D6FE8] text-[#0E0F12]'
                  : 'text-[#9BA1AE] hover:text-white'
              }`}
            >
              <Piano className="h-3.5 w-3.5" />
              <span>Piano Keys</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            data-testid="keys-patch-select"
            aria-label="Keys patch selector"
            value={keysPatch}
            onChange={(e) => onChangeKeysPatch(e.target.value as KeysPatchId)}
            className="font-lcd min-h-[44px] cursor-pointer rounded-xl border border-white/[0.1] bg-[#191B21] px-2.5 text-xs font-semibold text-[#C9ACF7] focus:border-[#9D6FE8] focus:outline-none"
          >
            {KEYS_PATCHES.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#181A20] text-[#F8FAFC]">
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="save-stem-keys-btn"
            aria-label="Save Keys stem"
            onClick={onSaveStem}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0E0F12] px-3 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#9D6FE8]/60 hover:text-white active:scale-95"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[#9D6FE8]" />
            <span>Save Keys</span>
          </button>
        </div>
      </div>

      {mode === 'smart' ? (
        <div className="flex flex-col gap-3">
          {/* Touch-Friendly Chord Pads (Active Section + Diatonic) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-10">
            {sectionChordPads.map((pad, idx) => {
              const id = `sec-${idx}-${pad.symbol}`;
              const isHit = activePad === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`smart-chord-pad-sec-${idx}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePressChord(id, pad.parsed.voicingMidi);
                  }}
                  style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
                  className={`touch-none select-none flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-2 text-center transition active:scale-95 ${
                    isHit
                      ? 'border-[#F8FAFC] bg-[#9D6FE8] text-[#0E0F12] shadow-[0_0_18px_rgba(157,111,232,0.55)]'
                      : 'border-[#9D6FE8]/60 bg-[#9D6FE8]/18 text-[#F8FAFC] hover:bg-[#9D6FE8]/28'
                  }`}
                >
                  <span className="font-lcd text-sm font-bold">{pad.symbol}</span>
                  <span className="text-[9px] uppercase tracking-wider opacity-75">
                    Section
                  </span>
                </button>
              );
            })}

            {diatonicPads.map((pad) => {
              const id = `dia-${pad.symbol}`;
              const isHit = activePad === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`smart-chord-pad-${pad.symbol}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePressChord(id, pad.parsed.voicingMidi);
                  }}
                  style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
                  className={`touch-none select-none flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-2 text-center transition active:scale-95 ${
                    isHit
                      ? 'border-[#F8FAFC] bg-[#9D6FE8]/85 text-[#0E0F12]'
                      : 'border-white/[0.1] bg-[#14161B] text-[#E4E4E7] hover:border-[#9D6FE8]/50 hover:bg-[#191B21]'
                  }`}
                >
                  <span className="font-lcd text-sm font-bold">{pad.symbol}</span>
                  <span className="text-[9px] uppercase tracking-wider text-[#8C93A3]">
                    {pad.source}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 9 Selectable Thai Indie Keys Style Cards */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {KEYS_STYLE_PROFILES.map((style) => {
              const active = keysStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  data-testid={`keys-style-${style.id}`}
                  aria-pressed={active}
                  onClick={() => onSelectKeysStyle(style.id)}
                  className={`flex min-h-[50px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                    active
                      ? 'border-[#9D6FE8] bg-[#9D6FE8]/20 text-[#F8FAFC] shadow-[0_0_14px_rgba(157,111,232,0.22)]'
                      : 'border-white/[0.08] bg-[#14161B] text-[#D4D8E1] hover:border-white/20 hover:bg-[#191B21]'
                  }`}
                >
                  <span className="text-xs font-bold leading-tight">{style.label}</span>
                  <span className="mt-0.5 text-[10px] leading-tight text-[#9BA1AE]">
                    {style.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Keys Tension Color & Auto Piano Fill Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#111214] p-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
                Tension Color
              </span>
              <div
                role="group"
                aria-label="Keys tension color"
                className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#0E0F12] p-0.5"
              >
                {KEYS_TENSION_OPTIONS.map((opt) => {
                  const active = keysTension === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`keys-tension-${opt.id}`}
                      aria-pressed={active}
                      onClick={() => onChangeKeysTension(opt.id)}
                      className={`font-lcd min-h-[44px] rounded-lg px-3 text-xs font-bold transition ${
                        active
                          ? 'bg-[#9D6FE8] text-[#0E0F12]'
                          : 'text-[#9BA1AE] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-testid="keys-auto-fill-toggle"
              aria-pressed={keysAutoFill}
              onClick={onToggleKeysAutoFill}
              className={`font-lcd inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition active:scale-95 ${
                keysAutoFill
                  ? 'border-[#22C55E]/70 bg-[#22C55E]/15 text-[#86EFAC]'
                  : 'border-white/[0.1] bg-[#191B21] text-[#9BA1AE] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Auto Piano Fill: {keysAutoFill ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {/* 1-Row Keys Rhythm Strip */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-white/[0.08] bg-[#111214] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
                  Keys Rhythm Strip ({stepsPerBar} steps)
                </span>
                {hasCustomMask && (
                  <span className="font-lcd rounded bg-[#9D6FE8]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#C9ACF7]">
                    CUSTOM
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="keys-rhythm-reset-btn"
                disabled={!hasCustomMask}
                onClick={onResetRhythmMask}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/[0.1] bg-[#191B21] px-2.5 text-[10px] font-semibold text-[#D4D8E1] transition hover:border-[#9D6FE8]/50 hover:text-white disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
            <div className="overflow-x-auto pb-0.5">
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${stepsPerBar}, minmax(34px, 1fr))`,
                }}
              >
                {Array.from({ length: stepsPerBar }, (_, idx) => {
                  const active = (activeStepMask[idx] ?? 0) > 0;
                  const isBeat = stepsPerBar === 12 ? idx % 2 === 0 : idx % 4 === 0;
                  const isPlayhead = isPlaying && currentStep === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`keys-step-${idx}`}
                      aria-label={`Keys step ${idx + 1}`}
                      aria-pressed={active}
                      onClick={() => onToggleRhythmStep(idx)}
                      className={`font-lcd flex min-h-[44px] flex-col items-center justify-center rounded-lg border text-[10px] font-bold transition active:scale-95 ${
                        active
                          ? 'border-[#9D6FE8] bg-[#9D6FE8]/30 text-[#F8FAFC] shadow-[0_0_8px_rgba(157,111,232,0.25)]'
                          : isBeat
                          ? 'border-white/[0.14] bg-[#1B1E26] text-[#8C93A3] hover:border-[#9D6FE8]/40'
                          : 'border-white/[0.06] bg-[#14161B] text-[#646B7A] hover:border-white/20'
                      } ${isPlayhead ? 'ring-2 ring-[#22C55E]' : ''}`}
                    >
                      <span>{idx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {/* Octave Controls */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#111214] px-3 py-1.5">
            <span className="font-lcd text-xs font-bold text-[#C9ACF7]">
              Range: C{octave} – C{octave + 2}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="piano-octave-down"
                aria-label="Octave down"
                disabled={octave <= 2}
                onClick={() => setOctave((o) => Math.max(2, o - 1))}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#191B21] text-[#E4E4E7] transition hover:border-[#9D6FE8]/60 disabled:opacity-35"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="font-lcd min-w-[44px] text-center text-xs font-bold text-[#F8FAFC]">
                C{octave}
              </span>
              <button
                type="button"
                data-testid="piano-octave-up"
                aria-label="Octave up"
                disabled={octave >= 4}
                onClick={() => setOctave((o) => Math.min(4, o + 1))}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#191B21] text-[#E4E4E7] transition hover:border-[#9D6FE8]/60 disabled:opacity-35"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Responsive 2-Octave Playable Piano */}
          <div
            data-testid="piano-keyboard"
            style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
            className="touch-none relative h-[132px] w-full select-none overflow-hidden rounded-xl border border-white/[0.12] bg-[#0B0C0F]"
          >
            {/* White Keys */}
            <div className="flex h-full w-full">
              {whiteKeys.map((wk) => {
                const isActive = activeMidi === wk.midi;
                return (
                  <button
                    key={wk.midi}
                    type="button"
                    data-testid={`piano-key-${wk.midi}`}
                    aria-label={`Piano key ${wk.label}`}
                    style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handlePressPianoKey(wk.midi);
                    }}
                    className={`touch-none select-none relative flex h-full flex-1 flex-col items-center justify-end border-r border-black/35 pb-2 transition last:border-r-0 ${
                      isActive
                        ? 'bg-[#D8C5FA] text-[#0E0F12]'
                        : 'bg-[#F4F5F7] text-[#525866] hover:bg-white'
                    }`}
                  >
                    {wk.isC && (
                      <span className="font-lcd text-[9px] font-bold">{wk.label}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Black Keys */}
            {blackKeys.map((bk) => {
              const isActive = activeMidi === bk.midi;
              return (
                <button
                  key={bk.midi}
                  type="button"
                  data-testid={`piano-key-${bk.midi}`}
                  aria-label={`Piano key MIDI ${bk.midi}`}
                  style={{
                    left: `${bk.leftPct}%`,
                    width: `${(100 / whiteKeys.length) * 0.62}%`,
                    touchAction: 'none',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handlePressPianoKey(bk.midi);
                  }}
                  className={`touch-none select-none absolute top-0 z-10 h-[58%] -translate-x-1/2 rounded-b-lg border border-black/80 shadow-md transition ${
                    isActive
                      ? 'bg-[#9D6FE8] shadow-[0_0_12px_rgba(157,111,232,0.8)]'
                      : 'bg-[#191B21] hover:bg-[#2A2D36]'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
