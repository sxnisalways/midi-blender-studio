import { describe, expect, it } from 'vitest';
import {
  clampDialValue,
  stepDialValue,
  valueToArcRatio,
} from '../src/components/RotaryDial';

describe('RotaryDial pure helpers', () => {
  it('clamps values cleanly within [min, max] and handles non-finite inputs', () => {
    expect(clampDialValue(50, 0, 100)).toBe(50);
    expect(clampDialValue(-12, 0, 100)).toBe(0);
    expect(clampDialValue(140, 0, 100)).toBe(100);
    expect(clampDialValue(Number.NaN, 10, 90)).toBe(10);
    expect(clampDialValue(Number.POSITIVE_INFINITY, 10, 90)).toBe(10);
  });

  it('steps values accurately and clamps at both bounds', () => {
    expect(stepDialValue(50, 1, { min: 0, max: 100, step: 5 })).toBe(55);
    expect(stepDialValue(50, -1, { min: 0, max: 100, step: 5 })).toBe(45);
    expect(stepDialValue(98, 1, { min: 0, max: 100, step: 5 })).toBe(100);
    expect(stepDialValue(2, -1, { min: 0, max: 100, step: 5 })).toBe(0);
  });

  it('computes normalized arc ratios safely including degenerate ranges', () => {
    expect(valueToArcRatio(0, 0, 100)).toBe(0);
    expect(valueToArcRatio(50, 0, 100)).toBe(0.5);
    expect(valueToArcRatio(100, 0, 100)).toBe(1);
    expect(valueToArcRatio(150, 0, 100)).toBe(1);
    expect(valueToArcRatio(25, 50, 50)).toBe(0);
  });
});
