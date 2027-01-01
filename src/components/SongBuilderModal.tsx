import { useEffect, useState } from 'react';
import { Sparkles, Wand2, X } from 'lucide-react';
import {
  ARRANGEMENT_TEMPLATES,
  ArrangementTemplateId,
} from '../data/songSections';
import {
  MusicalKey,
  parseChordProgressionText,
  suggestChordsForKey,
  THAI_INDIE_FEELS,
} from '../data/styleDna';

interface SongBuilderModalProps {
  isOpen: boolean;
  musicalKey: MusicalKey;
  initialChords: string[];
  initialFeelId: string;
  onClose: () => void;
  onBuildSong: (options: {
    templateId: ArrangementTemplateId;
    feelId: string;
    baseChords: string[];
    chorusChords?: string[];
  }) => void;
}

export function SongBuilderModal({
  isOpen,
  musicalKey,
  initialChords,
  initialFeelId,
  onClose,
  onBuildSong,
}: SongBuilderModalProps) {
  const [chordInput, setChordInput] = useState(initialChords.slice(0, 4).join(' | '));
  const [chorusChords, setChorusChords] = useState<string[] | undefined>(undefined);
  const [verseVariant, setVerseVariant] = useState(0);
  const [chorusVariant, setChorusVariant] = useState(0);
  const [selectedFeelId, setSelectedFeelId] = useState(initialFeelId);
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<ArrangementTemplateId>('warm-build');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setChordInput(initialChords.slice(0, 4).join(' | '));
      setChorusChords(undefined);
      setSelectedFeelId(initialFeelId);
      setStatusNote(null);
    }
  }, [isOpen, initialChords, initialFeelId]);

  if (!isOpen) return null;

  const handleSuggestVerse = () => {
    const next = suggestChordsForKey(musicalKey, 'verse', verseVariant);
    setChordInput(next.join(' | '));
    setVerseVariant((v) => v + 1);
    setStatusNote(`Verse suggestion in Key ${musicalKey}: ${next.join(' – ')}`);
  };

  const handleSuggestChorus = () => {
    const next = suggestChordsForKey(musicalKey, 'chorus', chorusVariant);
    setChorusChords(next);
    setChorusVariant((v) => v + 1);
    setStatusNote(`Chorus contrast in Key ${musicalKey}: ${next.join(' – ')}`);
  };

  const handleApply = () => {
    const parsed = parseChordProgressionText(chordInput);
    const baseChords =
      parsed.length > 0 ? parsed : suggestChordsForKey(musicalKey, 'verse', 0);
    onBuildSong({
      templateId: selectedTemplateId,
      feelId: selectedFeelId,
      baseChords,
      chorusChords,
    });
    onClose();
  };

  return (
    <div
      data-testid="song-builder-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Auto-Arrange Song Builder"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 pt-12 backdrop-blur-sm sm:p-6 sm:pt-16"
    >
      <div className="studio-glass w-full max-w-[780px] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#14161B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#181A20] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9D6FE8]/20 text-[#C9ACF7]">
              <Wand2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#F8FAFC]">Song Builder</h2>
              <p className="font-lcd text-[10px] text-[#9BA1AE]">
                Auto-arrange a full Thai Indie backing track in Key {musicalKey}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="song-builder-close"
            aria-label="Close Song Builder"
            onClick={onClose}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#0E0F12] text-[#D4D8E1] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto p-4">
          {/* Step 1: Chords + 1-Tap Suggest */}
          <div className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-lcd text-[11px] font-bold uppercase tracking-wider text-[#D4D8E1]">
                1. Your Chord Progression
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="suggest-chords-verse"
                  onClick={handleSuggestVerse}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#3B9EDB]/50 bg-[#3B9EDB]/15 px-3 text-xs font-semibold text-[#7CC7F2] transition hover:bg-[#3B9EDB]/25 active:scale-95"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Suggest Verse</span>
                </button>
                <button
                  type="button"
                  data-testid="suggest-chords-chorus"
                  onClick={handleSuggestChorus}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#9D6FE8]/50 bg-[#9D6FE8]/15 px-3 text-xs font-semibold text-[#C9ACF7] transition hover:bg-[#9D6FE8]/25 active:scale-95"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Suggest Chorus</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              data-testid="song-builder-chord-input"
              aria-label="Base chord progression"
              value={chordInput}
              onChange={(e) => setChordInput(e.target.value)}
              placeholder="G D/F# | Em7 D | C Bm | Am D"
              className="font-lcd min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#191B21] px-3 text-xs text-[#F8FAFC] placeholder:text-[#71717A] focus:border-[#9D6FE8] focus:outline-none"
            />
            <p className="font-lcd text-[10px] text-[#8C93A3]">
              Use | for 2 chords/bar (e.g. G D/F# | Em7 D | C Bm | Am D)
            </p>
            {statusNote && (
              <p
                data-testid="song-builder-suggest-status"
                className="font-lcd text-[10px] text-[#4ADE80]"
              >
                {statusNote}
              </p>
            )}
          </div>

          {/* Step 2: Thai Indie Feel */}
          <div className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
            <span className="font-lcd text-[11px] font-bold uppercase tracking-wider text-[#D4D8E1]">
              2. Pick a Thai Indie Feel
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {THAI_INDIE_FEELS.map((feel) => {
                const active = feel.id === selectedFeelId;
                return (
                  <button
                    key={feel.id}
                    type="button"
                    data-testid={`builder-feel-${feel.id}`}
                    aria-pressed={active}
                    onClick={() => setSelectedFeelId(feel.id)}
                    className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                      active
                        ? 'border-[#D9912A] bg-[#D9912A]/18 text-[#FDE68A]'
                        : 'border-white/[0.08] bg-[#191B21] text-[#D4D8E1] hover:border-white/20'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight">{feel.name}</span>
                    <span className="font-lcd text-[9px] opacity-75">
                      {feel.defaultSig} · {feel.bpm} BPM
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Arrangement Template Arc */}
          <div className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
            <span className="font-lcd text-[11px] font-bold uppercase tracking-wider text-[#D4D8E1]">
              3. Choose Arrangement Arc
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ARRANGEMENT_TEMPLATES.map((tpl) => {
                const active = tpl.id === selectedTemplateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`template-${tpl.id}`}
                    aria-pressed={active}
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`flex min-h-[88px] flex-col items-start justify-between gap-1.5 rounded-xl border p-3 text-left transition active:scale-[0.98] ${
                      active
                        ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#F8FAFC] shadow-[0_0_14px_rgba(34,197,94,0.2)]'
                        : 'border-white/[0.08] bg-[#191B21] text-[#D4D8E1] hover:border-white/20'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-[#F8FAFC]">{tpl.name}</div>
                      <div className="font-lcd text-[9px] text-[#9BA1AE]">
                        {tpl.referenceArtists}
                      </div>
                    </div>
                    <p className="text-[11px] leading-snug text-[#CBD5E1]">
                      {tpl.description}
                    </p>
                    <div className="font-lcd text-[9px] font-semibold text-[#4ADE80]">
                      {tpl.arcSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Action */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#191B21] px-4 text-xs font-semibold text-[#D4D8E1] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="build-song-apply-btn"
              onClick={handleApply}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#22C55E] px-5 text-xs font-bold text-[#052E16] shadow-[0_0_18px_rgba(34,197,94,0.3)] transition hover:bg-[#16A34A] active:scale-95"
            >
              <Wand2 className="h-4 w-4" />
              <span>Build Full Song</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
