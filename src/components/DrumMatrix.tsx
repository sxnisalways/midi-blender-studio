import {
  BookmarkPlus,
  LayoutGrid,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DRUM_LANES,
  DrumLane,
  DrumPattern,
  getStepsPerBar,
  THAI_INDIE_FEELS,
  TimeSignature,
} from '../data/styleDna';

interface DrumMatrixProps {
  timeSig: TimeSignature;
  pattern: DrumPattern;
  currentStep: number;
  isPlaying: boolean;
  autoFill: boolean;
  activeFeelId?: string;
  mutedDrumLanes?: Partial<Record<DrumLane, boolean>>;
  density?: number;
  humanize?: number;
  onSelectFeel?: (feelId: string) => void;
  onToggleLaneMute?: (lane: DrumLane) => void;
  onChangeDensity?: (val: number) => void;
  onChangeHumanize?: (val: number) => void;
  onToggleAutoFill: () => void;
  onTogglePad: (lane: DrumLane, stepIndex: number) => void;
  onSaveStem?: () => void;
}

const LANE_COLORS: Record<DrumLane, { active: string; accent: string }> = {
  kick: {
    active: 'bg-[#F59E0B]/75 border-[#FCD34D]/60',
    accent: 'bg-[#F59E0B] border-[#F8FAFC]/85 shadow-[0_0_10px_rgba(245,158,11,0.55)]',
  },
  snare: {
    active: 'bg-[#FB923C]/80 border-[#FDBA74]/60',
    accent: 'bg-[#F97316] border-[#F8FAFC]/85 shadow-[0_0_10px_rgba(249,115,22,0.55)]',
  },
  hihatClosed: {
    active: 'bg-[#22C55E]/70 border-[#86EFAC]/60',
    accent: 'bg-[#22C55E] border-[#F8FAFC]/85 shadow-[0_0_10px_rgba(34,197,94,0.5)]',
  },
  hihatOpen: {
    active: 'bg-[#38BDF8]/75 border-[#7DD3FC]/60',
    accent: 'bg-[#38BDF8] border-[#F8FAFC]/85 shadow-[0_0_10px_rgba(56,189,248,0.5)]',
  },
  perc: {
    active: 'bg-[#A855F7]/75 border-[#D8B4FE]/60',
    accent: 'bg-[#A855F7] border-[#F8FAFC]/85 shadow-[0_0_10px_rgba(168,85,247,0.5)]',
  },
};

function getStepLabel(index: number, sig: TimeSignature): string {
  if (sig === '6/8') {
    return index % 2 === 0 ? String(index / 2 + 1) : '·';
  }
  return index % 4 === 0 ? String(index / 4 + 1) : '·';
}

function isBeatDivider(index: number, sig: TimeSignature): boolean {
  if (index === 0) return false;
  return sig === '6/8' ? index === 6 : index % 4 === 0;
}

export function DrumMatrix({
  timeSig,
  pattern,
  currentStep,
  isPlaying,
  autoFill,
  activeFeelId,
  mutedDrumLanes = {},
  density = 68,
  humanize = 35,
  onSelectFeel,
  onToggleLaneMute,
  onChangeDensity,
  onChangeHumanize,
  onToggleAutoFill,
  onTogglePad,
  onSaveStem,
}: DrumMatrixProps) {
  const stepsPerBar = getStepsPerBar(timeSig);
  const stepIndices = Array.from({ length: stepsPerBar }, (_, i) => i);

  return (
    <div data-testid="drum-matrix" data-steps={stepsPerBar} className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-[#D9912A]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9BA1AE]">
            Drums Board
          </h2>
          <span className="font-lcd rounded border border-white/[0.08] bg-[#0E0F12] px-2 py-0.5 text-[10px] font-bold text-[#F1B65A]">
            {timeSig} · {stepsPerBar} STEPS
          </span>
          <span className="font-lcd hidden text-[10px] text-[#9BA1AE] sm:inline">
            {timeSig === '6/8' ? '1-2-3 | 4-5-6' : '1 | 2 | 3 | 4'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onSaveStem && (
            <button
              type="button"
              data-testid="save-stem-drums-btn"
              aria-label="Save Drums stem"
              onClick={onSaveStem}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0E0F12] px-3 text-xs font-semibold text-[#E4E4E7] transition hover:border-[#D9912A]/60 hover:text-white active:scale-95"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#D9912A]" />
              <span>Save Stem</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Row: 6 Thai Indie Feel Cards */}
      {onSelectFeel && (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {THAI_INDIE_FEELS.map((feel) => {
            const active = activeFeelId === feel.id;
            return (
              <button
                key={feel.id}
                type="button"
                data-testid={`feel-card-${feel.id}`}
                aria-pressed={active}
                onClick={() => onSelectFeel(feel.id)}
                className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition active:scale-[0.98] ${
                  active
                    ? 'border-[#D9912A] bg-[#D9912A]/20 text-[#F8FAFC] shadow-[0_0_14px_rgba(217,145,42,0.25)]'
                    : 'border-white/[0.08] bg-[#14161B] text-[#D4D8E1] hover:border-white/20 hover:bg-[#191B21]'
                }`}
              >
                <span className="truncate text-[11px] font-bold">{feel.name}</span>
                <span className="font-lcd truncate text-[9px] text-[#9BA1AE]">
                  {feel.defaultSig} · {feel.bpm} BPM
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Middle: Step Ruler + 5-Row Grid with Per-Lane Mute */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="w-[98px] shrink-0 sm:w-[110px]" />
          <div
            className="grid flex-1 gap-1"
            style={{ gridTemplateColumns: `repeat(${stepsPerBar}, minmax(0, 1fr))` }}
          >
            {stepIndices.map((idx) => {
              const isPlayhead = isPlaying && currentStep === idx;
              const isDownbeat = timeSig === '6/8' ? idx === 0 || idx === 6 : idx === 0 || idx === 8;
              return (
                <div
                  key={`ruler-${idx}`}
                  data-testid={`matrix-col-header-${idx}`}
                  className={`font-lcd flex h-5 items-center justify-center rounded text-[10px] font-bold transition ${
                    isPlayhead
                      ? 'bg-[#22C55E] text-[#052E16]'
                      : isDownbeat
                        ? 'text-[#F8FAFC]'
                        : 'text-[#71717A]'
                  } ${isBeatDivider(idx, timeSig) ? 'ml-0.5 sm:ml-1' : ''}`}
                >
                  {getStepLabel(idx, timeSig)}
                </div>
              );
            })}
          </div>
        </div>

        {DRUM_LANES.map((lane) => {
          const laneSteps = pattern[lane.id];
          const colors = LANE_COLORS[lane.id];
          const isMuted = Boolean(mutedDrumLanes[lane.id]);
          return (
            <div
              key={lane.id}
              data-testid={`drum-lane-row-${lane.id}`}
              data-muted={isMuted ? 'true' : 'false'}
              className={`flex items-center gap-1.5 transition sm:gap-2 ${
                isMuted ? 'opacity-45' : 'opacity-100'
              }`}
            >
              <div className="flex w-[98px] shrink-0 items-center gap-1.5 sm:w-[110px]">
                <button
                  type="button"
                  data-testid={`drum-lane-mute-${lane.id}`}
                  aria-label={`${isMuted ? 'Unmute' : 'Mute'} ${lane.label} lane`}
                  aria-pressed={isMuted}
                  onClick={() => onToggleLaneMute?.(lane.id)}
                  className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border transition active:scale-95 ${
                    isMuted
                      ? 'border-rose-500/70 bg-rose-500/20 text-rose-300'
                      : 'border-white/[0.08] bg-[#14161B] text-[#9BA1AE] hover:border-white/25 hover:text-white'
                  }`}
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <span className="font-lcd min-w-0 truncate text-[11px] font-bold tracking-wider text-[#E4E4E7]">
                  {lane.label}
                </span>
              </div>

              <div
                className="grid flex-1 gap-1"
                style={{ gridTemplateColumns: `repeat(${stepsPerBar}, minmax(0, 1fr))` }}
              >
                {stepIndices.map((stepIdx) => {
                  const vel = laneSteps[stepIdx] ?? 0;
                  const isActive = vel > 0;
                  const isAccent = vel >= 95;
                  const isPlayhead = isPlaying && currentStep === stepIdx;
                  const isDownbeat =
                    timeSig === '6/8' ? stepIdx === 0 || stepIdx === 6 : stepIdx === 0 || stepIdx === 8;

                  return (
                    <button
                      key={`${lane.id}-${stepIdx}`}
                      type="button"
                      aria-label={`${lane.label} step ${stepIdx + 1} ${isActive ? (isAccent ? 'accent' : 'on') : 'off'}`}
                      aria-pressed={isActive}
                      onClick={() => onTogglePad(lane.id, stepIdx)}
                      className={`relative flex min-h-[44px] w-full items-center justify-center rounded-lg border transition active:scale-95 ${
                        isActive
                          ? isAccent
                            ? colors.accent
                            : colors.active
                          : isDownbeat
                            ? 'border-white/15 bg-[#2C2C30] hover:border-[#F59E0B]/50'
                            : 'border-white/[0.09] bg-[#232326] hover:border-white/25'
                      } ${isPlayhead ? 'ring-2 ring-[#22C55E] ring-offset-1 ring-offset-[#1C1C1E]' : ''} ${
                        isBeatDivider(stepIdx, timeSig) ? 'ml-0.5 sm:ml-1' : ''
                      }`}
                    >
                      {isActive && (
                        <span
                          className={`rounded-full bg-[#111214] transition-all ${
                            isAccent ? 'h-2.5 w-2.5 opacity-90' : 'h-1.5 w-1.5 opacity-60'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Bar: Auto Fill + Density + Human Feel */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/[0.08] bg-[#111214] p-3 md:grid-cols-3">
        <button
          type="button"
          data-testid="auto-fill-toggle"
          aria-pressed={autoFill}
          onClick={onToggleAutoFill}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${
            autoFill
              ? 'border-[#D9912A]/70 bg-[#D9912A]/18 text-[#F1B65A]'
              : 'border-white/[0.08] bg-[#14161B] text-[#9BA1AE] hover:text-white'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Auto Fill Bar 4: {autoFill ? 'ON' : 'OFF'}</span>
        </button>

        <label className="flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
              <Sliders className="h-3 w-3 text-[#D9912A]" />
              Density
            </span>
            <span className="font-lcd text-[11px] font-bold text-[#F8FAFC]">{density}%</span>
          </div>
          <input
            type="range"
            aria-label="Drum density"
            min={20}
            max={100}
            value={density}
            onChange={(e) => onChangeDensity?.(Number(e.target.value))}
            className="track-vol-slider min-h-[28px] w-full"
            style={{ '--slider-accent': '#D9912A' } as React.CSSProperties}
          />
        </label>

        <label className="flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9BA1AE]">
              Human Feel
            </span>
            <span className="font-lcd text-[11px] font-bold text-[#F8FAFC]">{humanize}%</span>
          </div>
          <input
            type="range"
            aria-label="Human feel"
            min={0}
            max={100}
            value={humanize}
            onChange={(e) => onChangeHumanize?.(Number(e.target.value))}
            className="track-vol-slider min-h-[28px] w-full"
            style={{ '--slider-accent': '#D9912A' } as React.CSSProperties}
          />
        </label>
      </div>
    </div>
  );
}
