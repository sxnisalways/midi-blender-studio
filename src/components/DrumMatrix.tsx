import { LayoutGrid } from 'lucide-react';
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
  onTogglePad: (lane: DrumLane, stepIndex: number) => void;
}

const LANE_COLORS: Record<DrumLane, { active: string; accent: string }> = {
  kick: {
    active: 'bg-[#7C3AED]/85 border-[#A78BFA]/70',
    accent: 'bg-[#7C3AED] border-[#F8FAFC]/80 shadow-[0_0_12px_rgba(124,58,237,0.65)]',
  },
  snare: {
    active: 'bg-[#6366F1]/85 border-[#A5B4FC]/70',
    accent: 'bg-[#6366F1] border-[#F8FAFC]/80 shadow-[0_0_12px_rgba(99,102,241,0.65)]',
  },
  hihatClosed: {
    active: 'bg-[#22C55E]/75 border-[#86EFAC]/70',
    accent: 'bg-[#22C55E] border-[#F8FAFC]/80 shadow-[0_0_12px_rgba(34,197,94,0.6)]',
  },
  hihatOpen: {
    active: 'bg-emerald-500/80 border-emerald-200/70',
    accent: 'bg-emerald-400 border-[#F8FAFC]/80 shadow-[0_0_12px_rgba(52,211,153,0.6)]',
  },
  perc: {
    active: 'bg-violet-400/80 border-violet-200/70',
    accent: 'bg-violet-400 border-[#F8FAFC]/80 shadow-[0_0_12px_rgba(167,139,250,0.6)]',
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
  onTogglePad,
}: DrumMatrixProps) {
  const stepsPerBar = getStepsPerBar(timeSig);
  const stepIndices = Array.from({ length: stepsPerBar }, (_, i) => i);

  return (
    <section
      className="rounded-2xl border studio-border bg-[#0F172A] p-3 sm:p-4"
      data-testid="drum-matrix"
      data-steps={stepsPerBar}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-[#22C55E]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            Drum Matrix
          </h2>
          <span className="font-lcd rounded border studio-border bg-[#090C14] px-2 py-0.5 text-[10px] font-bold text-[#F8FAFC]">
            {timeSig} · {stepsPerBar} STEPS
          </span>
        </div>
        <span className="font-lcd text-[10px] text-[#94A3B8]">
          {timeSig === '6/8' ? '1-2-3 | 4-5-6' : '1 | 2 | 3 | 4'}
        </span>
      </div>

      {/* Step Ruler */}
      <div className="mb-1 flex items-center gap-1.5 sm:gap-2">
        <div className="w-12 shrink-0 sm:w-14" />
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
                      : 'text-[#64748B]'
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
              <div className="font-lcd w-12 shrink-0 truncate text-[11px] font-bold tracking-wider text-[#CBD5E1] sm:w-14">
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
                            ? 'border-white/15 bg-[#1B243B] hover:border-[#7C3AED]/50'
                            : 'studio-border bg-[#151C2F] hover:border-white/20'
                      } ${isPlayhead ? 'ring-2 ring-[#22C55E] ring-offset-1 ring-offset-[#0F172A]' : ''} ${
                        isBeatDivider(stepIdx, timeSig) ? 'ml-0.5 sm:ml-1' : ''
                      }`}
                    >
                      {isActive && (
                        <span
                          className={`rounded-full bg-[#F8FAFC] transition-all ${
                            isAccent ? 'h-2.5 w-2.5 opacity-95' : 'h-1.5 w-1.5 opacity-70'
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
    </section>
  );
}
