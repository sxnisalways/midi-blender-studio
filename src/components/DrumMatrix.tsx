import { BookmarkPlus, LayoutGrid, Sparkles } from 'lucide-react';
import {
  DRUM_LANES,
  DrumLane,
  DrumPattern,
  getStepsPerBar,
  TimeSignature,
} from '../data/styleDna';

interface DrumMatrixProps {
  timeSig: TimeSignature;
  pattern: DrumPattern;
  currentStep: number;
  isPlaying: boolean;
  autoFill: boolean;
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
    // 12 sixteenth-note steps grouped as 2 dotted-quarter beats: 1-2-3 | 4-5-6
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
  onToggleAutoFill,
  onTogglePad,
  onSaveStem,
}: DrumMatrixProps) {
  const stepsPerBar = getStepsPerBar(timeSig);
  const stepIndices = Array.from({ length: stepsPerBar }, (_, i) => i);

  return (
    <div data-testid="drum-matrix" data-steps={stepsPerBar}>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-[#D9912A]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9BA1AE]">
            Drum Editor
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
          <button
            type="button"
            data-testid="auto-fill-toggle"
            aria-pressed={autoFill}
            onClick={onToggleAutoFill}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${
              autoFill
                ? 'border-[#D9912A]/70 bg-[#D9912A]/18 text-[#F1B65A]'
                : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Auto Fill Bar 4: {autoFill ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Step Ruler */}
      <div className="mb-1 flex items-center gap-1.5 sm:gap-2">
        <div className="w-11 shrink-0 sm:w-14" />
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

      {/* Lanes */}
      <div className="flex flex-col gap-1.5">
        {DRUM_LANES.map((lane) => {
          const laneSteps = pattern[lane.id];
          const colors = LANE_COLORS[lane.id];
          return (
            <div key={lane.id} className="flex items-center gap-1.5 sm:gap-2">
              <div className="font-lcd w-11 shrink-0 truncate text-[11px] font-bold tracking-wider text-[#E4E4E7] sm:w-14">
                {lane.label}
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
    </div>
  );
}
