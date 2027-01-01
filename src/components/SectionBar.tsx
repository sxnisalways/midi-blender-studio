import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ListMusic,
  Plus,
  Repeat,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  getTotalSongBars,
  PlaybackMode,
  SongSection,
} from '../data/songSections';

interface SectionBarProps {
  sections: SongSection[];
  activeSectionId: string;
  playbackMode: PlaybackMode;
  isPlaying: boolean;
  onSelectSection: (id: string) => void;
  onTogglePlaybackMode: () => void;
  onOpenSongBuilder?: () => void;
  onAddSection: () => void;
  onDuplicateSection: (id: string) => void;
  onReorderSection: (id: string, direction: -1 | 1) => void;
  onDeleteSection: (id: string) => void;
  onToggleSectionBars: (id: string) => void;
}

export function SectionBar({
  sections,
  activeSectionId,
  playbackMode,
  isPlaying,
  onSelectSection,
  onTogglePlaybackMode,
  onOpenSongBuilder,
  onAddSection,
  onDuplicateSection,
  onReorderSection,
  onDeleteSection,
  onToggleSectionBars,
}: SectionBarProps) {
  const activeIdx = Math.max(
    0,
    sections.findIndex((s) => s.id === activeSectionId)
  );
  const activeSection = sections[activeIdx] ?? sections[0];
  const totalBars = getTotalSongBars(sections);

  return (
    <section
      data-testid="section-bar"
      aria-label="Song sections arrangement bar"
      className="studio-glass flex min-w-0 items-center gap-2 overflow-hidden rounded-2xl border px-2.5 py-1.5"
    >
      {/* Playback Mode Toggle (Loop Section vs Song Mode) */}
      <button
        type="button"
        data-testid="playback-mode-toggle"
        aria-pressed={playbackMode === 'song'}
        onClick={onTogglePlaybackMode}
        className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-95 ${
          playbackMode === 'song'
            ? 'border-[#22C55E]/70 bg-[#22C55E]/15 text-[#4ADE80]'
            : 'border-white/[0.1] bg-[#191B21] text-[#D4D8E1] hover:border-white/25'
        }`}
      >
        {playbackMode === 'song' ? (
          <ListMusic className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Repeat className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="whitespace-nowrap">
          {playbackMode === 'song' ? `Song Mode · ${totalBars}b` : 'Loop Section'}
        </span>
      </button>

      {onOpenSongBuilder && (
        <button
          type="button"
          data-testid="open-song-builder-btn"
          onClick={onOpenSongBuilder}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#9D6FE8]/60 bg-[#9D6FE8]/18 px-3 text-xs font-bold text-[#D8C5FA] transition hover:border-[#9D6FE8] hover:bg-[#9D6FE8]/28 active:scale-95"
        >
          <Wand2 className="h-3.5 w-3.5 shrink-0" />
          <span className="whitespace-nowrap">Song Builder</span>
        </button>
      )}

      {/* Scrollable Rounded Hairline Section Pills */}
      <div className="studio-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
        {sections.map((section, idx) => {
          const isActive = section.id === activeSectionId;
          return (
            <button
              key={section.id}
              type="button"
              data-testid={`section-chip-${idx}`}
              data-active={isActive ? 'true' : 'false'}
              onClick={() => onSelectSection(section.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                isActive
                  ? isPlaying && playbackMode === 'song'
                    ? 'border-[#22C55E]/80 bg-[#22C55E]/18 text-[#4ADE80] shadow-[0_0_12px_rgba(34,197,94,0.24)]'
                    : 'border-[#9D6FE8]/80 bg-[#9D6FE8]/18 text-[#D8C5FA]'
                  : 'border-white/[0.08] bg-[#0E0F12]/70 text-[#9BA1AE] hover:border-white/20 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="whitespace-nowrap">{section.name}</span>
              <span className="opacity-50" aria-hidden="true">·</span>
              <span className="font-lcd text-[11px] font-bold opacity-90">
                {section.bars}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          data-testid="add-section-btn"
          aria-label="Add song section"
          onClick={onAddSection}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-dashed border-[#9D6FE8]/45 bg-[#9D6FE8]/[0.06] px-3 text-xs font-semibold text-[#C9ACF7] transition hover:border-[#9D6FE8] hover:bg-[#9D6FE8]/15 active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Add</span>
        </button>
      </div>

      {/* Active Section Quick Actions */}
      {activeSection && (
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="section-bars-toggle"
            aria-label="Toggle section bar length between 4 and 8 bars"
            onClick={() => onToggleSectionBars(activeSection.id)}
            className="font-lcd hidden min-h-[44px] items-center justify-center rounded-full border border-white/[0.08] bg-[#191B21] px-3 text-[11px] font-bold text-[#D4D8E1] transition hover:border-white/20 sm:inline-flex"
          >
            {activeSection.bars}B
          </button>

          <button
            type="button"
            data-testid="section-move-left-btn"
            aria-label="Move section left"
            disabled={activeIdx <= 0}
            onClick={() => onReorderSection(activeSection.id, -1)}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/[0.08] bg-[#191B21] text-[#9BA1AE] transition hover:text-white disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-testid="section-move-right-btn"
            aria-label="Move section right"
            disabled={activeIdx >= sections.length - 1}
            onClick={() => onReorderSection(activeSection.id, 1)}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/[0.08] bg-[#191B21] text-[#9BA1AE] transition hover:text-white disabled:opacity-35"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-testid="section-duplicate-btn"
            aria-label="Duplicate active section"
            onClick={() => onDuplicateSection(activeSection.id)}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/[0.08] bg-[#191B21] text-[#9BA1AE] transition hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-testid="section-delete-btn"
            aria-label="Delete active section"
            disabled={sections.length <= 1}
            onClick={() => onDeleteSection(activeSection.id)}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/[0.08] bg-[#191B21] text-rose-300 transition hover:border-rose-500/50 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}
