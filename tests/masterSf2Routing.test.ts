import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  filterPresetsForTrack,
  Sf2PresetOption,
  SoundEngine,
} from '../src/audio/soundEngine';
import {
  clearSf2,
  getSf2Metadata,
  loadSf2,
  saveSf2,
  updateMasterTrackPreset,
} from '../src/storage/sf2Store';
import { getBassPatchMeta, getKeysPatchMeta } from '../src/data/styleDna';

const MOCK_GM_PRESETS: Sf2PresetOption[] = [
  { bank: 0, program: 0, name: 'Acoustic Grand Piano' },
  { bank: 0, program: 4, name: 'Electric Piano 1' },
  { bank: 0, program: 16, name: 'Drawbar Organ' },
  { bank: 0, program: 24, name: 'Nylon Guitar' },
  { bank: 0, program: 27, name: 'Clean Electric Guitar' },
  { bank: 0, program: 32, name: 'Acoustic Bass' },
  { bank: 0, program: 33, name: 'Fingered Bass' },
  { bank: 0, program: 34, name: 'Picked Bass' },
  { bank: 0, program: 38, name: 'Synth Bass 1' },
  { bank: 0, program: 48, name: 'String Ensemble 1' },
  { bank: 0, program: 56, name: 'Trumpet' },
  { bank: 0, program: 88, name: 'New Age Pad' },
  { bank: 0, program: 95, name: 'Sweep Pad' },
  { bank: 1, program: 81, name: 'Deep Sub Bass' },
  { bank: 128, program: 0, name: 'Standard Kit' },
  { bank: 128, program: 8, name: 'Room Kit' },
  { bank: 128, program: 16, name: 'Power Kit' },
  { bank: 128, program: 24, name: 'Electronic Kit' },
  { bank: 128, program: 32, name: 'Jazz Kit' },
  { bank: 128, program: 40, name: 'Brush Kit' },
];

const MOCK_BANK0_DRUM_ONLY: Sf2PresetOption[] = [
  { bank: 0, program: 0, name: 'Indie Acoustic Kit' },
  { bank: 0, program: 1, name: 'Lo-Fi Dry Kit' },
];

describe('TASK-011: Master SF2 Category Filtering & Multi-Channel Routing', () => {
  beforeEach(async () => {
    await clearSf2('master');
    await clearSf2('drums');
    await clearSf2('bass');
    await clearSf2('keys');
  });

  it('filters presets accurately for drums, bass, keys, bank-0 fallback, and showAll=true', () => {
    // Drums: only bank >= 128 kits when present
    const drumFiltered = filterPresetsForTrack(MOCK_GM_PRESETS, 'drums', false);
    expect(drumFiltered.length).toBe(6);
    expect(drumFiltered.every((p) => p.bank >= 128)).toBe(true);
    expect(drumFiltered.map((p) => p.name)).toContain('Room Kit');

    // Drums fallback: Bank-0-only drum SF2 returns all presets unchanged
    const drumBank0 = filterPresetsForTrack(MOCK_BANK0_DRUM_ONLY, 'drums', false);
    expect(drumBank0).toEqual(MOCK_BANK0_DRUM_ONLY);

    // Drums showAll: includes everything with bank >= 128 sorted first
    const drumAll = filterPresetsForTrack(MOCK_GM_PRESETS, 'drums', true);
    expect(drumAll.length).toBe(MOCK_GM_PRESETS.length);
    expect(drumAll[0].bank).toBeGreaterThanOrEqual(128);
    expect(drumAll[5].bank).toBeGreaterThanOrEqual(128);
    expect(drumAll[6].bank).toBeLessThan(128);

    // Bass: GM 32..39 OR /bass/i in name (melodic only)
    const bassFiltered = filterPresetsForTrack(MOCK_GM_PRESETS, 'bass', false);
    expect(bassFiltered.map((p) => p.name)).toEqual([
      'Acoustic Bass',
      'Fingered Bass',
      'Picked Bass',
      'Synth Bass 1',
      'Deep Sub Bass',
    ]);
    expect(bassFiltered.every((p) => p.bank < 128)).toBe(true);

    // Bass showAll: all melodic presets
    const bassAll = filterPresetsForTrack(MOCK_GM_PRESETS, 'bass', true);
    expect(bassAll.every((p) => p.bank < 128)).toBe(true);
    expect(bassAll.length).toBe(MOCK_GM_PRESETS.filter((p) => p.bank < 128).length);

    // Keys: GM 0..31 and GM 88..95 (melodic only)
    const keysFiltered = filterPresetsForTrack(MOCK_GM_PRESETS, 'keys', false);
    expect(keysFiltered.map((p) => p.name)).toEqual([
      'Acoustic Grand Piano',
      'Electric Piano 1',
      'Drawbar Organ',
      'Nylon Guitar',
      'Clean Electric Guitar',
      'New Age Pad',
      'Sweep Pad',
    ]);
    expect(keysFiltered.every((p) => p.bank < 128)).toBe(true);

    // Keys showAll: all melodic presets
    const keysAll = filterPresetsForTrack(MOCK_GM_PRESETS, 'keys', true);
    expect(keysAll.every((p) => p.bank < 128)).toBe(true);
    expect(keysAll.length).toBe(MOCK_GM_PRESETS.filter((p) => p.bank < 128).length);
  });

  it('persists, updates, and clears independent masterTrackPresets without losing master buffer', async () => {
    // Returns null when no master SF2 record exists
    const missing = await updateMasterTrackPreset('drums', {
      bank: 128,
      program: 8,
      name: 'Room Kit',
    });
    expect(missing).toBeNull();

    const payload = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x73, 0x66, 0x62, 0x6b]);
    await saveSf2('GeneralUser-GS.sf2', payload.buffer, 'master');

    await updateMasterTrackPreset('drums', { bank: 128, program: 8, name: 'Room Kit' });
    await updateMasterTrackPreset('bass', { bank: 0, program: 33, name: 'Fingered Bass' });
    const afterKeys = await updateMasterTrackPreset('keys', {
      bank: 0,
      program: 4,
      name: 'Electric Piano 1',
    });

    expect(afterKeys?.masterTrackPresets).toEqual({
      drums: { bank: 128, program: 8, name: 'Room Kit' },
      bass: { bank: 0, program: 33, name: 'Fingered Bass' },
      keys: { bank: 0, program: 4, name: 'Electric Piano 1' },
    });

    // Updating one track does not clobber others
    await updateMasterTrackPreset('bass', { bank: 0, program: 38, name: 'Synth Bass 1' });
    const metaMid = await getSf2Metadata('master');
    expect(metaMid?.masterTrackPresets?.drums?.program).toBe(8);
    expect(metaMid?.masterTrackPresets?.bass?.program).toBe(38);
    expect(metaMid?.masterTrackPresets?.keys?.program).toBe(4);

    // Clearing one track preserves other tracks and master binary buffer
    await updateMasterTrackPreset('keys', null);
    const reloaded = await loadSf2('master');
    expect(reloaded?.masterTrackPresets).toEqual({
      drums: { bank: 128, program: 8, name: 'Room Kit' },
      bass: { bank: 0, program: 38, name: 'Synth Bass 1' },
    });
    expect(Array.from(new Uint8Array(reloaded!.data))).toEqual(Array.from(payload));

    // Replacing master SF2 clears masterTrackPresets
    await saveSf2('NewMaster.sf2', payload.buffer, 'master');
    const replacedMeta = await getSf2Metadata('master');
    expect(replacedMeta?.masterTrackPresets).toBeUndefined();
  });

  it('routes isolated per-track channels on shared master synth and respects override priority', () => {
    const engine = new SoundEngine();
    const setDrumsCalls: Array<[number, boolean]> = [];
    const mockMasterSynth = {
      soundBankManager: { addSoundBank: vi.fn(async () => {}) },
      midiChannels: Array.from({ length: 16 }, (_, ch) => ({
        setDrums: (isDrum: boolean) => setDrumsCalls.push([ch, isDrum]),
      })),
      isReady: Promise.resolve(),
      connect: vi.fn(),
      disconnect: vi.fn(),
      noteOn: vi.fn(),
      noteOff: vi.fn(),
      programChange: vi.fn(),
      controllerChange: vi.fn(),
      stopAll: vi.fn(),
      destroy: vi.fn(),
    };

    // Inject mock master synth with no dedicated track synths
    (engine as unknown as { sf2Synths: Record<string, unknown> }).sf2Synths.master =
      mockMasterSynth;

    engine.setSlotPreset('drums', 128, 8, 'Room Kit');
    engine.setSlotPreset('bass', 0, 38, 'Synth Bass 1');
    engine.setSlotPreset('keys', 0, 4, 'Electric Piano 1');

    expect(mockMasterSynth.programChange).toHaveBeenCalledWith(9, 8);
    expect(mockMasterSynth.programChange).toHaveBeenCalledWith(0, 38);
    expect(mockMasterSynth.programChange).toHaveBeenCalledWith(1, 4);
    expect(setDrumsCalls).toContainEqual([9, true]);
    expect(setDrumsCalls).toContainEqual([0, false]);
    expect(setDrumsCalls).toContainEqual([1, false]);

    // While manual overrides are active, setPatches MUST NOT overwrite bass/keys channels
    mockMasterSynth.programChange.mockClear();
    engine.setPatches('indie-pick', 'dream-pad');
    expect(mockMasterSynth.programChange).not.toHaveBeenCalled();

    // Clearing overrides restores board patches and default drum kit B128:P000
    engine.clearSlotPreset('drums');
    engine.clearSlotPreset('bass');
    engine.clearSlotPreset('keys');

    expect(mockMasterSynth.programChange).toHaveBeenCalledWith(9, 0);
    expect(mockMasterSynth.programChange).toHaveBeenCalledWith(
      0,
      getBassPatchMeta('indie-pick').gmProgram
    );
    expect(mockMasterSynth.programChange).toHaveBeenCalledWith(
      1,
      getKeysPatchMeta('dream-pad').gmProgram
    );
  });
});
