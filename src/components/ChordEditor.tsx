import { useEffect, useState } from 'react';
import { Check, ClipboardPaste, Sparkles, X } from 'lucide-react';
import {
  CHORD_QUALITIES,
  CHORD_ROOTS,
  formatBarChords,
  formatChordFromParts,
  MusicalKey,
  parseChordProgressionText,
  SLASH_BASS_OPTIONS,
  splitBarChords,
  splitChordParts,
  suggestChordsForKey,
  suggestPassingChords,
} from '../data/styleDna';

interface ChordEditorProps {
  chords: string[];
  bars: 4 | 8;
  musicalKey?: MusicalKey;
  currentBar: number;
  selectedBarIndex: number | null;
  onSelectBarIndex: (idx: number | null) => void;
  onUpdateChord: (barIndex: number, chord: string) => void;
  onApplyChordList: (chords: string[]) => void;
}

export function ChordEditor({
  chords,
  bars,
  musicalKey = 'C',
  currentBar,
  selectedBarIndex,
  onSelectBarIndex,
  onUpdateChord,
  onApplyChordList,
}: ChordEditorProps) {
  const [pasteText, setPasteText] = useState<string>('');
  const [suggestVariant, setSuggestVariant] = useState<number>(0);
  const [activeHalfIndex, setActiveHalfIndex] = useState<0 | 1>(0);
  const [pasteFeedback, setPasteFeedback] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setActiveHalfIndex(0);
  }, [selectedBarIndex]);

  const visibleChords = Array.from(
    { length: bars },
    (_, i) => chords[i % Math.max(1, chords.length)] ?? 'Imaj7'
  );
  const activeChordIdx = currentBar % Math.max(1, visibleChords.length);

  const selectedBarEntry =
    selectedBarIndex !== null ? visibleChords[selectedBarIndex] ?? '' : '';
  const selectedBarSlots = selectedBarEntry ? splitBarChords(selectedBarEntry) : [];
  const isSplitSelected = selectedBarSlots.length === 2;
  const clampedHalfIndex: 0 | 1 = isSplitSelected ? activeHalfIndex : 0;
  const editingSymbol = selectedBarSlots[clampedHalfIndex] ?? selectedBarSlots[0] ?? '';

  const editingParts =
    selectedBarIndex !== null && editingSymbol
      ? splitChordParts(editingSymbol)
      : null;

  const updateSelectedSlot = (nextChord: string) => {
    if (selectedBarIndex === null) return;
    if (!isSplitSelected) {
      onUpdateChord(selectedBarIndex, nextChord);
      return;
    }
    const nextSlots = [...selectedBarSlots];
    nextSlots[clampedHalfIndex] = nextChord;
    onUpdateChord(selectedBarIndex, formatBarChords(nextSlots));
  };

  const handleToggleSplit = () => {
    if (selectedBarIndex === null || selectedBarSlots.length === 0) return;
    if (isSplitSelected) {
      onUpdateChord(selectedBarIndex, selectedBarSlots[0]);
      setActiveHalfIndex(0);
    } else {
      const first = selectedBarSlots[0];
      onUpdateChord(selectedBarIndex, formatBarChords([first, first]));
      setActiveHalfIndex(1);
    }
  };

  const handleApplyPaste = () => {
    const parsed = parseChordProgressionText(pasteText);
    if (parsed.length === 0) {
      setPasteFeedback({
        type: 'error',
        message: 'No valid chords found (try: G D/F# | Em7 D | C Bm | Am D)',
      });
      return;
    }
    onApplyChordList(parsed);
    setPasteFeedback({
      type: 'ok',
      message: `Applied ${parsed.length} bar${parsed.length > 1 ? 's' : ''}`,
    });
    setTimeout(() => setPasteFeedback(null), 2400);
  };

  const handleSuggest = () => {
    const types = ['verse', 'pre-chorus', 'chorus'] as const;
    const sectionType = types[Math.floor(suggestVariant / 3) % types.length];
    const next = suggestChordsForKey(musicalKey, sectionType, suggestVariant);
    setSuggestVariant((v) => v + 1);
    onApplyChordList(next);
    setPasteText(next.join(' | '));
    setPasteFeedback({
      type: 'ok',
      message: `Suggested ${sectionType} (${musicalKey}): ${next.join(' – ')}`,
    });
    setTimeout(() => setPasteFeedback(null), 2600);
  };

  const handleAddPassing = () => {
    const next = suggestPassingChords(visibleChords, musicalKey);
    const changed = next.some((bar, i) => bar !== visibleChords[i]);
    if (!changed) {
      setPasteFeedback({
        type: 'ok',
        message: 'Passing chords already present or no transitions matched',
      });
      setTimeout(() => setPasteFeedback(null), 2400);
      return;
    }
    onApplyChordList(next);
    setPasteText(next.join(' | '));
    setPasteFeedback({
      type: 'ok',
      message: `Added passing chords (${musicalKey})`,
    });
    setTimeout(() => setPasteFeedback(null), 2400);
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/[0.09] bg-[#111214] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
          Voice-Led Progression (Tap Bar to Edit)
        </span>
        <span className="font-lcd text-[10px] text-[#A1A1AA]">{bars} BARS</span>
      </div>

      {/* Editable Bar Chord Chips */}
      <div
        className={`grid gap-1.5 ${
          bars === 8 ? 'grid-cols-4 sm:grid-cols-8' : 'grid-cols-4'
        }`}
      >
        {visibleChords.map((chord, idx) => {
          const isCurrent = idx === activeChordIdx;
          const isEditing = selectedBarIndex === idx;
          const slots = splitBarChords(chord);
          const isSplit = slots.length === 2;
          return (
            <button
              key={`chord-chip-${idx}`}
              type="button"
              data-testid={`chord-chip-${idx}`}
              aria-pressed={isEditing}
              onClick={() => onSelectBarIndex(isEditing ? null : idx)}
              className={`font-lcd flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-1 text-center transition active:scale-95 ${
                isEditing
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                  : isCurrent
                  ? 'border-[#A855F7]/80 bg-[#A855F7]/20 text-[#D8B4FE]'
                  : 'border-white/[0.09] bg-[#232326] text-[#E4E4E7] hover:border-white/25'
              }`}
            >
              <span className="text-[9px] font-medium text-[#A1A1AA]">
                B{idx + 1}{isSplit ? ' ½+½' : ''}
              </span>
              {isSplit ? (
                <span className="flex w-full items-center justify-center gap-1 text-[11px] font-bold leading-tight">
                  <span className="truncate">{slots[0]}</span>
                  <span className="text-white/30">|</span>
                  <span className="truncate">{slots[1]}</span>
                </span>
              ) : (
                <span className="text-xs font-bold">{chord}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Inline Root + Quality + Split-Bar + Slash Bass Chord Picker */}
      {selectedBarIndex !== null && editingParts && (
        <div
          data-testid="chord-picker-popover"
          className="flex flex-col gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#1C1C1E] p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-lcd text-[11px] font-bold text-[#FBBF24]">
              Editing Bar {selectedBarIndex + 1}:{' '}
              {isSplitSelected ? `${selectedBarSlots[0]} | ${selectedBarSlots[1]}` : selectedBarEntry}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="chord-split-toggle"
                aria-pressed={isSplitSelected}
                onClick={handleToggleSplit}
                className={`font-lcd min-h-[44px] rounded-lg border px-2.5 text-[11px] font-bold transition active:scale-95 ${
                  isSplitSelected
                    ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                    : 'border-white/[0.12] bg-[#232326] text-[#E4E4E7] hover:border-white/25'
                }`}
              >
                Split Bar (½+½)
              </button>
              <button
                type="button"
                aria-label="Close chord picker"
                onClick={() => onSelectBarIndex(null)}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-lg bg-[#232326] text-[#A1A1AA] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 1st / 2nd Half Tabs when Split Bar is active */}
          {isSplitSelected && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="chord-half-0-btn"
                aria-pressed={clampedHalfIndex === 0}
                onClick={() => setActiveHalfIndex(0)}
                className={`font-lcd min-h-[44px] rounded-lg border px-2 text-xs font-bold transition ${
                  clampedHalfIndex === 0
                    ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                    : 'border-white/[0.09] bg-[#232326] text-[#A1A1AA] hover:text-white'
                }`}
              >
                1st Half: {selectedBarSlots[0]}
              </button>
              <button
                type="button"
                data-testid="chord-half-1-btn"
                aria-pressed={clampedHalfIndex === 1}
                onClick={() => setActiveHalfIndex(1)}
                className={`font-lcd min-h-[44px] rounded-lg border px-2 text-xs font-bold transition ${
                  clampedHalfIndex === 1
                    ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                    : 'border-white/[0.09] bg-[#232326] text-[#A1A1AA] hover:text-white'
                }`}
              >
                2nd Half: {selectedBarSlots[1]}
              </button>
            </div>
          )}

          {/* Root Row */}
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
            {CHORD_ROOTS.map((root) => {
              const selected = editingParts.root === root;
              return (
                <button
                  key={root}
                  type="button"
                  data-testid={`chord-root-${root}`}
                  onClick={() =>
                    updateSelectedSlot(
                      formatChordFromParts(root, editingParts.quality, editingParts.bass)
                    )
                  }
                  className={`font-lcd min-h-[38px] rounded-lg border text-xs font-bold transition ${
                    selected
                      ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                      : 'border-white/[0.09] bg-[#232326] text-[#E4E4E7] hover:border-white/25'
                  }`}
                >
                  {root}
                </button>
              );
            })}
          </div>

          {/* Quality Row */}
          <div className="grid grid-cols-5 gap-1 sm:grid-cols-10">
            {CHORD_QUALITIES.map((quality) => {
              const selected = editingParts.quality === quality;
              return (
                <button
                  key={quality}
                  type="button"
                  data-testid={`chord-quality-${quality}`}
                  onClick={() =>
                    updateSelectedSlot(
                      formatChordFromParts(editingParts.root, quality, editingParts.bass)
                    )
                  }
                  className={`font-lcd min-h-[38px] rounded-lg border text-[11px] font-bold transition ${
                    selected
                      ? 'border-[#A855F7] bg-[#A855F7]/20 text-[#D8B4FE]'
                      : 'border-white/[0.09] bg-[#232326] text-[#E4E4E7] hover:border-white/25'
                  }`}
                >
                  {quality}
                </button>
              );
            })}
          </div>

          {/* Slash Bass + Quality Select Row */}
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="chord-quality-select"
                className="font-lcd text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]"
              >
                Quality
              </label>
              <select
                id="chord-quality-select"
                data-testid="chord-quality-select"
                aria-label="Chord quality"
                value={editingParts.quality}
                onChange={(e) =>
                  updateSelectedSlot(
                    formatChordFromParts(editingParts.root, e.target.value, editingParts.bass)
                  )
                }
                className="font-lcd min-h-[44px] rounded-lg border border-white/[0.12] bg-[#232326] px-3 text-xs font-bold text-[#F8FAFC] focus:border-[#A855F7] focus:outline-none"
              >
                {CHORD_QUALITIES.map((quality) => (
                  <option key={quality} value={quality}>
                    {quality}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label
                htmlFor="chord-bass-select"
                className="font-lcd text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]"
              >
                Slash Bass (/Note)
              </label>
              <select
                id="chord-bass-select"
                data-testid="chord-bass-select"
                aria-label="Slash bass note"
                value={editingParts.bass}
                onChange={(e) =>
                  updateSelectedSlot(
                    formatChordFromParts(editingParts.root, editingParts.quality, e.target.value)
                  )
                }
                className="font-lcd min-h-[44px] rounded-lg border border-white/[0.12] bg-[#232326] px-3 text-xs font-bold text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="">Auto (Root)</option>
                {SLASH_BASS_OPTIONS.map((note) => (
                  <option key={note} value={note}>
                    /{note}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Quick Paste Chord Bar */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <div className="relative min-w-0 flex-1">
          <ClipboardPaste className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" />
          <input
            type="text"
            data-testid="chord-paste-input"
            aria-label="Paste chord progression"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleApplyPaste();
            }}
            placeholder="G D/F# | Em7 D | C Bm | Am D"
            className="font-lcd min-h-[44px] w-full rounded-xl border border-white/[0.09] bg-[#232326] pr-3 pl-8 text-xs text-[#F8FAFC] placeholder:text-[#71717A] focus:border-[#A855F7] focus:outline-none"
          />
        </div>
        <button
          type="button"
          data-testid="chord-paste-apply-btn"
          onClick={handleApplyPaste}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-[#A855F7]/60 bg-[#A855F7]/20 px-3 text-xs font-bold text-[#D8B4FE] transition hover:bg-[#A855F7]/30 active:scale-95"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Apply</span>
        </button>
        <button
          type="button"
          data-testid="chord-suggest-btn"
          aria-label="Suggest Thai Indie chord progression in current key"
          onClick={handleSuggest}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-[#3B9EDB]/60 bg-[#3B9EDB]/15 px-3 text-xs font-bold text-[#7CC7F2] transition hover:bg-[#3B9EDB]/25 active:scale-95"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Suggest</span>
        </button>
        <button
          type="button"
          data-testid="chord-passing-btn"
          aria-label="Insert Thai ballad passing split-bar chords"
          onClick={handleAddPassing}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-3 text-xs font-bold text-[#FCD34D] transition hover:bg-[#F59E0B]/25 active:scale-95"
        >
          <span>+ Passing</span>
        </button>
      </div>

      {pasteFeedback && (
        <span
          data-testid="chord-paste-status"
          className={`font-lcd text-[10px] ${
            pasteFeedback.type === 'ok' ? 'text-[#22C55E]' : 'text-rose-300'
          }`}
        >
          {pasteFeedback.message}
        </span>
      )}
    </div>
  );
}
