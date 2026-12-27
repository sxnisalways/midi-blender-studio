import { useState } from 'react';
import {
  BookmarkPlus,
  Library,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import type { TrackId } from '../midi/patternEngine';
import type { StemRecord } from '../storage/stemStore';

interface StemLibraryPanelProps {
  stems: StemRecord[];
  stemStatus: string | null;
  onSaveStem: (track: TrackId, customName?: string) => void;
  onLoadStem: (stem: StemRecord) => void;
  onDeleteStem: (id: string) => void;
}

const TRACK_STYLE: Record<
  TrackId,
  { label: string; badge: string; btn: string }
> = {
  drums: {
    label: 'DRUMS',
    badge: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40',
    btn: 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FBBF24] hover:bg-[#F59E0B]/25',
  },
  bass: {
    label: 'BASS',
    badge: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/40',
    btn: 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#7DD3FC] hover:bg-[#38BDF8]/25',
  },
  keys: {
    label: 'KEYS/GTR',
    badge: 'bg-[#A855F7]/15 text-[#D8B4FE] border-[#A855F7]/40',
    btn: 'border-[#A855F7]/45 bg-[#A855F7]/15 text-[#D8B4FE] hover:bg-[#A855F7]/25',
  },
};

export function StemLibraryPanel({
  stems,
  stemStatus,
  onSaveStem,
  onLoadStem,
  onDeleteStem,
}: StemLibraryPanelProps) {
  const [stemName, setStemName] = useState('');
  const [filter, setFilter] = useState<'all' | TrackId>('all');

  const visibleStems =
    filter === 'all' ? stems : stems.filter((s) => s.track === filter);

  const handleSave = (track: TrackId) => {
    onSaveStem(track, stemName.trim() || undefined);
    setStemName('');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header & Quick Save Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Library className="h-4 w-4 text-[#22C55E]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
            IndexedDB Stem Library
          </h2>
          <span className="font-lcd rounded border border-white/[0.09] bg-[#111214] px-2 py-0.5 text-[10px] font-bold text-[#F8FAFC]">
            {stems.length} SAVED
          </span>
        </div>
        {stemStatus && (
          <span
            data-testid="stem-status"
            className="font-lcd rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 px-2.5 py-1 text-[11px] text-[#22C55E]"
          >
            {stemStatus}
          </span>
        )}
      </div>

      {/* Save Current Track Bar */}
      <div className="flex flex-col gap-2 rounded-xl border border-white/[0.09] bg-[#232326] p-3 sm:flex-row sm:items-center">
        <input
          type="text"
          data-testid="stem-name-input"
          aria-label="Custom stem name"
          placeholder="Optional stem name (e.g. Mars Snare Pocket)"
          value={stemName}
          onChange={(e) => setStemName(e.target.value)}
          className="min-h-[44px] flex-1 rounded-xl border border-white/[0.09] bg-[#111214] px-3 text-xs text-[#F8FAFC] placeholder:text-[#71717A] focus:border-[#22C55E]/60 focus:outline-none"
        />
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:shrink-0">
          <button
            type="button"
            data-testid="panel-save-drums-btn"
            onClick={() => handleSave('drums')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${TRACK_STYLE.drums.btn}`}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Drums</span>
          </button>
          <button
            type="button"
            data-testid="panel-save-bass-btn"
            onClick={() => handleSave('bass')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${TRACK_STYLE.bass.btn}`}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Bass</span>
          </button>
          <button
            type="button"
            data-testid="panel-save-keys-btn"
            onClick={() => handleSave('keys')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${TRACK_STYLE.keys.btn}`}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Keys</span>
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter saved stems">
        {(['all', 'drums', 'bass', 'keys'] as const).map((key) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={active}
              className={`font-lcd min-h-[36px] rounded-lg border px-3 text-[11px] font-bold uppercase transition ${
                active
                  ? 'border-[#22C55E]/70 bg-[#22C55E]/15 text-[#22C55E]'
                  : 'border-white/[0.09] bg-[#111214] text-[#A1A1AA] hover:text-white'
              }`}
            >
              {key === 'all' ? 'All Tracks' : key}
            </button>
          );
        })}
      </div>

      {/* Saved Stems List */}
      <div data-testid="stem-list" className="flex flex-col gap-2">
        {visibleStems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#111214] px-4 py-6 text-center text-xs text-[#A1A1AA]">
            No saved stems yet. Tap <strong className="text-[#F8FAFC]">Save</strong> on any track row above (or use the buttons here) to store reusable Drums, Bass, or Keys stems in IndexedDB and mix them across projects.
          </div>
        ) : (
          visibleStems.map((stem) => {
            const style = TRACK_STYLE[stem.track];
            return (
              <div
                key={stem.id}
                data-testid="stem-item"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.09] bg-[#232326] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`font-lcd rounded border px-1.5 py-0.5 text-[10px] font-bold ${style.badge}`}
                    >
                      {style.label}
                    </span>
                    <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {stem.name}
                    </span>
                  </div>
                  <div className="font-lcd mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[#A1A1AA]">
                    <span>{stem.timeSig}</span>
                    <span>{stem.bpm} BPM</span>
                    <span>Key {stem.key}</span>
                    {stem.sourcePresetName && <span>· {stem.sourcePresetName}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="load-stem-btn"
                    onClick={() => onLoadStem(stem)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#22C55E]/50 bg-[#22C55E]/15 px-3 text-xs font-semibold text-[#22C55E] transition hover:bg-[#22C55E]/25 active:scale-95"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    <span>Load / Mix</span>
                  </button>
                  <button
                    type="button"
                    data-testid="delete-stem-btn"
                    aria-label={`Delete stem ${stem.name}`}
                    onClick={() => onDeleteStem(stem.id)}
                    className="inline-flex min-h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.09] bg-[#111214] text-rose-300 transition hover:border-rose-500/60 hover:bg-rose-500/15 active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
