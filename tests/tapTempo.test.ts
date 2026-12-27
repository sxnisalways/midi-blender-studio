import { describe, expect, it } from 'vitest';
import { computeTapTempoBpm } from '../src/audio/soundEngine';

describe('computeTapTempoBpm (TASK-004)', () => {
  it('waits for 3+ taps before returning BPM', () => {
    const t1 = computeTapTempoBpm([], 1000);
    expect(t1.bpm).toBeNull();
    const t2 = computeTapTempoBpm(t1.taps, 1500);
    expect(t2.bpm).toBeNull();
    const t3 = computeTapTempoBpm(t2.taps, 2000);
    expect(t3.bpm).toBe(120);
  });

  it('clamps BPM to 40–200 range', () => {
    const slow = computeTapTempoBpm([0, 2000], 4000);
    expect(slow.bpm).toBe(40);
    const fast = computeTapTempoBpm([0, 150], 300);
    expect(fast.bpm).toBe(200);
  });

  it('resets history after 2.5s idle gap', () => {
    const reset = computeTapTempoBpm([0, 500, 1000], 4000);
    expect(reset.bpm).toBeNull();
    expect(reset.taps).toEqual([4000]);
  });
});
