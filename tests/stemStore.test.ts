import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS } from '../src/data/styleDna';
import {
  clearAllStems,
  deleteStem,
  getStem,
  listStems,
  saveStem,
} from '../src/storage/stemStore';

describe('IndexedDB Stem Library Store (AC-2)', () => {
  beforeEach(async () => {
    await clearAllStems();
  });

  it('supports full CRUD lifecycle across drums, bass, and keys stems with filtering', async () => {
    expect(await listStems()).toEqual([]);

    const mars = BUILT_IN_PRESETS[0];
    const drumsStem = await saveStem({
      track: 'drums',
      name: 'Mars Snare Pocket',
      timeSig: '6/8',
      bpm: 120,
      key: 'C',
      sourcePresetName: mars.name,
      payload: {
        pattern: mars.drums68,
        grooveFeel: 'laid-back-68',
        humanize: 55,
        swing: 12,
        autoFill: true,
      },
    });

    const bassStem = await saveStem({
      track: 'bass',
      name: 'Mars Root Groove',
      timeSig: '6/8',
      bpm: 120,
      key: 'C',
      sourcePresetName: mars.name,
      payload: {
        steps: mars.bass68,
        patch: 'finger-bass',
        grooveFeel: 'tight',
        humanize: 35,
        swing: 8,
      },
    });

    const keysStem = await saveStem({
      track: 'keys',
      name: 'Mars Clean Strum',
      timeSig: '6/8',
      bpm: 120,
      key: 'C',
      sourcePresetName: mars.name,
      payload: {
        steps: mars.synth68,
        chords: mars.chords,
        patch: 'clean-guitar',
        grooveFeel: 'neo-soul',
        humanize: 62,
        swing: 16,
      },
    });

    const all = await listStems();
    expect(all).toHaveLength(3);

    const onlyDrums = await listStems('drums');
    expect(onlyDrums).toHaveLength(1);
    expect(onlyDrums[0].id).toBe(drumsStem.id);

    const fetched = await getStem(keysStem.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.track).toBe('keys');
    if (fetched?.track === 'keys') {
      expect(fetched.payload.chords).toEqual(mars.chords);
      expect(fetched.payload.patch).toBe('clean-guitar');
      expect(fetched.payload.grooveFeel).toBe('neo-soul');
    }

    await deleteStem(bassStem.id);
    const remaining = await listStems();
    expect(remaining).toHaveLength(2);
    expect(await getStem(bassStem.id)).toBeNull();

    await clearAllStems();
    expect(await listStems()).toEqual([]);
  });

  it('deep-clones pattern arrays so later mutations do not corrupt stored stems', async () => {
    const mars = BUILT_IN_PRESETS[0];
    const mutableKick = [...mars.drums68.kick];
    const saved = await saveStem({
      track: 'drums',
      name: 'Immutable Check',
      timeSig: '6/8',
      bpm: 120,
      key: 'C',
      payload: {
        pattern: {
          ...mars.drums68,
          kick: mutableKick,
        },
        grooveFeel: 'laid-back-68',
        humanize: 40,
        swing: 10,
        autoFill: true,
      },
    });

    mutableKick[0] = 0;
    const loaded = await getStem(saved.id);
    expect(loaded?.track).toBe('drums');
    if (loaded?.track === 'drums') {
      expect(loaded.payload.pattern.kick[0]).toBe(mars.drums68.kick[0]);
    }
  });
});
