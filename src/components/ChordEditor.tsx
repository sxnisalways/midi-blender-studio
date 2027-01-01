import { useState } from 'react';
import { Check, ClipboardPaste, Sparkles, X } from 'lucide-react';
import {
  CHORD_QUALITIES,
  CHORD_ROOTS,
  formatChordFromParts,
  MusicalKey,
  parseChordProgressionText,
  splitChordParts,
  suggestChordsForKey,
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
  const [pasteFeedback, setPasteFeedback] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);

  const visibleChords = Array.from(
    { length: bars },
    (_, i) => chords[i % Math.max(1, chords.length)] ?? 'Imaj7'
  );
  const activeChordIdx = currentBar % Math.max(1, visibleChords.length);

  const editingParts =
    selectedBarIndex !== null && visibleChords[selectedBarIndex]
      ? splitChordParts(visibleChords[selectedBarIndex])
      : null;

  const handleApplyPaste = () => {
    const parsed = parseChordProgressionText(pasteText);
    if (parsed.length === 0) {
      setPasteFeedback({
        type: 'error',
        message: 'No valid chords found (try: | Cmaj7 | Am7 | Fmaj7 | G6 |)',
      });
      return;
    }
    onApplyChordList(parsed);
    setPasteFeedback({
      type: 'ok',
      message: `Applied ${parsed.length} chord${parsed.length > 1 ? 's' : ''}`,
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
              <span className="text-[9px] font-medium text-[#A1A1AA]">B{idx + 1}</span>
              <span className="text-xs font-bold">{chord}</span>
            </button>
          );
        })}
      </div>

      {/* Inline Root + Quality Chord Picker */}
      {selectedBarIndex !== null && editingParts && (
        <div
          data-testid="chord-picker-popover"
          className="flex flex-col gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#1C1C1E] p-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-lcd text-[11px] font-bold text-[#FBBF24]">
              Editing Bar {selectedBarIndex + 1}: {visibleChords[selectedBarIndex]}
            </span>
            <button
              type="button"
              aria-label="Close chord picker"
              onClick={() => onSelectBarIndex(null)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#232326] text-[#A1A1AA] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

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
                    onUpdateChord(
                      selectedBarIndex,
                      formatChordFromParts(root, editingParts.quality)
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
                    onUpdateChord(
                      selectedBarIndex,
                      formatChordFromParts(editingParts.root, quality)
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
            placeholder="| Cmaj7 | Am7 | Fmaj7 | G6 |"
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
