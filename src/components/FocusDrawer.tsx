import type { ReactNode } from 'react';
import {
  AudioLines,
  AudioWaveform,
  ChevronDown,
  ChevronUp,
  Drum,
  Piano,
} from 'lucide-react';
import type { SelectedTrackId } from './TrackTimeline';

export type FocusDrawerTab = 'drums' | 'bass' | 'keys' | 'audioLoop' | 'stems' | 'projects' | 'fx';

interface FocusDrawerProps {
  selectedTrack: SelectedTrackId;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  drumsPanel: ReactNode;
  bassPanel: ReactNode;
  keysPanel: ReactNode;
  audioLoopPanel: ReactNode;
}

const TRACK_HEADER_META: Record<
  SelectedTrackId,
  { label: string; subtitle: string; accent: string; icon: typeof Drum }
> = {
  drums: {
    label: 'Drums Board',
    subtitle: 'Thai Indie Feels · 5-Row Grid · RIM (37)',
    accent: '#D9912A',
    icon: Drum,
  },
  bass: {
    label: 'Bass Board',
    subtitle: 'Thai Indie Bass Grooves & Patch',
    accent: '#3B9EDB',
    icon: AudioWaveform,
  },
  keys: {
    label: 'Keys Board',
    subtitle: 'Smart Chords & 2-Octave Piano',
    accent: '#9D6FE8',
    icon: Piano,
  },
  audioLoop: {
    label: 'Audio Loop',
    subtitle: 'WAV / MP3 / M4A Backing Loop',
    accent: '#1EA896',
    icon: AudioLines,
  },
};

export function FocusDrawer({
  selectedTrack,
  collapsed,
  onToggleCollapsed,
  drumsPanel,
  bassPanel,
  keysPanel,
  audioLoopPanel,
}: FocusDrawerProps) {
  const meta = TRACK_HEADER_META[selectedTrack];
  const Icon = meta.icon;

  return (
    <section
      data-testid="focus-drawer"
      data-active-board={selectedTrack}
      aria-label={`${meta.label} instrument panel`}
      className="studio-glass overflow-hidden rounded-2xl border"
    >
      {/* Context-Aware Single Board Header + Collapse Chevron */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#14161B]/90 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08]"
            style={{ backgroundColor: `${meta.accent}20`, color: meta.accent }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <div
              data-testid="active-board-title"
              className="truncate text-xs font-bold tracking-wide text-[#F8FAFC]"
            >
              {meta.label}
            </div>
            <div className="truncate text-[10px] text-[#8C93A3]">{meta.subtitle}</div>
          </div>
        </div>

        <button
          type="button"
          data-testid="drawer-collapse-btn"
          aria-label={collapsed ? 'Expand instrument board' : 'Collapse instrument board'}
          aria-expanded={!collapsed}
          onClick={onToggleCollapsed}
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] transition hover:text-white active:scale-95"
        >
          {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="p-3 sm:p-4">
          {selectedTrack === 'drums' && drumsPanel}
          {selectedTrack === 'bass' && bassPanel}
          {selectedTrack === 'keys' && keysPanel}
          {selectedTrack === 'audioLoop' && audioLoopPanel}
        </div>
      )}
    </section>
  );
}
