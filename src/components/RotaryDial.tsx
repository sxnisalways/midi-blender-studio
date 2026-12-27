import { useEffect, useId, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';

export interface DialStepConfig {
  min: number;
  max: number;
  step: number;
}

export function clampDialValue(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function stepDialValue(
  current: number,
  delta: number,
  config: DialStepConfig
): number {
  const next = current + delta * config.step;
  return clampDialValue(Math.round(next * 100) / 100, config.min, config.max);
}

export function valueToArcRatio(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return clampDialValue((value - min) / (max - min), 0, 1);
}

export interface RotaryDialOption {
  id: string;
  label: string;
  caption?: string;
}

interface RotaryDialProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accent?: string;
  displayValue?: string;
  subtitle?: string;
  onChange: (value: number) => void;
  options?: RotaryDialOption[];
  selectedOptionId?: string;
  onSelectOption?: (optionId: string) => void;
  dialTestId?: string;
  readoutTestId?: string;
  sliderTestId?: string;
  popoverTestId?: string;
  decTestId?: string;
  incTestId?: string;
  doneTestId?: string;
  sliderClassName?: string;
}

const SVG_SIZE = 72;
const CENTER = SVG_SIZE / 2;
const RADIUS = 28;
const START_ANGLE_DEG = 135;
const SWEEP_ANGLE_DEG = 270;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const clampedSweep = Math.max(0.5, Math.min(359.9, endAngle - startAngle));
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, startAngle + clampedSweep);
  const largeArcFlag = clampedSweep > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function RotaryDial({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '%',
  accent = '#22C55E',
  displayValue,
  subtitle,
  onChange,
  options,
  selectedOptionId,
  onSelectOption,
  dialTestId,
  readoutTestId,
  sliderTestId,
  popoverTestId,
  decTestId,
  incTestId,
  doneTestId,
  sliderClassName = 'studio-slider-accent',
}: RotaryDialProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelId = useId();
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const safeValue = clampDialValue(value, min, max);
  const ratio = valueToArcRatio(safeValue, min, max);
  const trackPath = describeArc(
    CENTER,
    CENTER,
    RADIUS,
    START_ANGLE_DEG,
    START_ANGLE_DEG + SWEEP_ANGLE_DEG
  );
  const activeEnd = START_ANGLE_DEG + Math.max(0.01, ratio) * SWEEP_ANGLE_DEG;
  const valuePath = describeArc(CENTER, CENTER, RADIUS, START_ANGLE_DEG, activeEnd);
  const indicatorAngle = START_ANGLE_DEG + ratio * SWEEP_ANGLE_DEG;
  const indicatorPt = polarToCartesian(CENTER, CENTER, RADIUS - 6, indicatorAngle);

  const formattedValue = displayValue ?? `${Math.round(safeValue)}${unit}`;

  const handleStep = (delta: number) => {
    if (options && options.length > 0 && onSelectOption) {
      const idx = Math.max(
        0,
        options.findIndex((o) => o.id === selectedOptionId)
      );
      const nextIdx = (idx + delta + options.length) % options.length;
      onSelectOption(options[nextIdx].id);
      return;
    }
    onChange(stepDialValue(safeValue, delta, { min, max, step }));
  };

  return (
    <div ref={containerRef} className="relative flex flex-col items-center">
      <button
        type="button"
        data-testid={dialTestId}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-labelledby={labelId}
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex min-h-[44px] w-full flex-col items-center justify-center rounded-2xl border px-2 py-2.5 transition active:scale-[0.98] ${
          open
            ? 'border-white/25 bg-[#191B21] shadow-[0_0_20px_rgba(0,0,0,0.45)]'
            : 'border-white/[0.08] bg-[#0E0F12]/80 hover:border-white/20 hover:bg-[#14161C]'
        }`}
      >
        <div className="relative h-[72px] w-[72px]">
          <svg
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            className="h-full w-full"
            aria-hidden="true"
          >
            {/* Subtle knob face */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS - 8}
              fill="#171920"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
            {/* Background track arc */}
            <path
              d={trackPath}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Active value arc */}
            <path
              d={valuePath}
              fill="none"
              stroke={accent}
              strokeWidth="5"
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 5px ${accent}66)` }}
            />
            {/* Pointer dot */}
            <circle cx={indicatorPt.x} cy={indicatorPt.y} r="2.8" fill="#F8FAFC" />
          </svg>

          <span
            data-testid={readoutTestId}
            className="font-lcd pointer-events-none absolute inset-0 flex items-center justify-center pt-1 text-[11px] font-bold text-[#F8FAFC]"
          >
            {formattedValue}
          </span>
        </div>

        <span
          id={labelId}
          className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9BA1AE] group-hover:text-[#F8FAFC]"
        >
          {label}
        </span>
        {subtitle && (
          <span className="font-lcd mt-0.5 truncate text-[10px] text-[#7D8596]">
            {subtitle}
          </span>
        )}
      </button>

      {/* Inline Tap-to-Edit Numeric Stepper + Precision Slider Popover */}
      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={`Edit ${label}`}
          data-testid={popoverTestId}
          className="studio-glass mt-2 w-full min-w-[210px] max-w-[300px] rounded-2xl border border-white/[0.14] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.65)] sm:absolute sm:top-full sm:left-1/2 sm:z-30 sm:-translate-x-1/2"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E4E4E7]">
              {label}
            </span>
            <button
              type="button"
              data-testid={doneTestId}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/[0.1] bg-[#0E0F12] px-2.5 text-[11px] font-semibold text-[#E4E4E7] transition hover:border-white/25"
            >
              <X className="h-3.5 w-3.5" />
              <span>Done</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid={decTestId}
              aria-label={`Decrease ${label}`}
              onClick={() => handleStep(-1)}
              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#0E0F12] text-[#E4E4E7] transition hover:border-white/25 active:scale-95"
            >
              <Minus className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 flex-1 flex-col items-center leading-tight">
              <span
                className="font-lcd text-base font-bold"
                style={{ color: accent }}
              >
                {formattedValue}
              </span>
              {subtitle && (
                <span className="font-lcd truncate text-[10px] text-[#9BA1AE]">
                  {subtitle}
                </span>
              )}
            </div>

            <button
              type="button"
              data-testid={incTestId}
              aria-label={`Increase ${label}`}
              onClick={() => handleStep(1)}
              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#0E0F12] text-[#E4E4E7] transition hover:border-white/25 active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {options && options.length > 0 && onSelectOption ? (
            <div className="mt-2.5 flex flex-col gap-1.5">
              {options.map((opt) => {
                const selected = opt.id === selectedOptionId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectOption(opt.id)}
                    className={`flex min-h-[44px] items-center justify-between rounded-xl border px-2.5 text-left text-xs font-semibold transition ${
                      selected
                        ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#F8FAFC]'
                        : 'border-white/[0.08] bg-[#0E0F12] text-[#9BA1AE] hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.caption && (
                      <span className="font-lcd text-[10px] opacity-80">
                        {opt.caption}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-1">
              <input
                type="range"
                data-testid={sliderTestId}
                aria-label={label}
                min={min}
                max={max}
                step={step}
                value={safeValue}
                onChange={(e) => onChange(clampDialValue(Number(e.target.value), min, max))}
                className={`studio-slider ${sliderClassName}`}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
