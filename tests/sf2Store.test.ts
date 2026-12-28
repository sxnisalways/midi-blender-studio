import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearSf2,
  formatByteSize,
  getAllSf2Metadata,
  getSf2Metadata,
  getTotalSf2Bytes,
  loadSf2,
  saveSf2,
  SF2_RAM_WARNING_BYTES,
  updateSf2SelectedPreset,
  validateSf2FileName,
} from '../src/storage/sf2Store';
import { SoundEngine } from '../src/audio/soundEngine';
import { BUILT_IN_PRESETS } from '../src/data/styleDna';

describe('SF2 IndexedDB Storage & Fallback Engine (AC-3)', () => {
  beforeEach(async () => {
    await clearSf2('master');
    await clearSf2('drums');
    await clearSf2('bass');
    await clearSf2('keys');
  });

  it('saves, loads binary buffer intact, reads metadata, and clears .sf2 record', async () => {
    expect(await loadSf2()).toBeNull();
    expect(await getSf2Metadata()).toBeNull();

    // Create dummy SF2 header bytes: "RIFF....sfbk"
    const payload = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x04, 0x00, 0x00, 0x00, 0x73, 0x66, 0x62, 0x6b,
    ]);
    const savedMeta = await saveSf2('MuldjordKit.sf2', payload.buffer);
    expect(savedMeta.name).toBe('MuldjordKit.sf2');
    expect(savedMeta.size).toBe(payload.byteLength);
    expect(savedMeta.updatedAt).toBeGreaterThan(0);

    const meta = await getSf2Metadata();
    expect(meta?.name).toBe('MuldjordKit.sf2');
    expect(meta?.size).toBe(payload.byteLength);

    const loaded = await loadSf2();
    expect(loaded).not.toBeNull();
    expect(Array.from(new Uint8Array(loaded!.data))).toEqual(Array.from(payload));

    await clearSf2();
    expect(await loadSf2()).toBeNull();
    expect(await getSf2Metadata()).toBeNull();
  });

  it('isolates per-track SF2 slots (drums, bass, keys, master) and calculates total bytes', async () => {
    const drumsData = new Uint8Array(1024).fill(1);
    const bassData = new Uint8Array(2048).fill(2);
    const keysData = new Uint8Array(4096).fill(3);
    const masterData = new Uint8Array(512).fill(4);

    await saveSf2('Drums.sf2', drumsData.buffer, 'drums');
    await saveSf2('Bass.sf2', bassData.buffer, 'bass');
    await saveSf2('Piano.sf2', keysData.buffer, 'keys');
    await saveSf2('Master.sf2', masterData.buffer, 'master');

    const all = await getAllSf2Metadata();
    expect(all.drums?.name).toBe('Drums.sf2');
    expect(all.bass?.name).toBe('Bass.sf2');
    expect(all.keys?.name).toBe('Piano.sf2');
    expect(all.master?.name).toBe('Master.sf2');
    expect(getTotalSf2Bytes(all)).toBe(1024 + 2048 + 4096 + 512);
    expect(SF2_RAM_WARNING_BYTES).toBe(200 * 1024 * 1024);

    await clearSf2('bass');
    const afterClear = await getAllSf2Metadata();
    expect(afterClear.bass).toBeNull();
    expect(afterClear.drums?.name).toBe('Drums.sf2');
    expect(afterClear.keys?.name).toBe('Piano.sf2');
    expect(getTotalSf2Bytes(afterClear)).toBe(1024 + 4096 + 512);
  });

  it('formats byte sizes cleanly for UI readouts', () => {
    expect(formatByteSize(0)).toBe('0 B');
    expect(formatByteSize(512)).toBe('512 B');
    expect(formatByteSize(2048)).toBe('2.0 KB');
    expect(formatByteSize(5 * 1024 * 1024)).toBe('5.00 MB');
  });

  it('validates SF2 filenames and rejects compressed archives (.7z, .zip, .rar, .tar, .gz) (TASK-006)', () => {
    expect(validateSf2FileName('MuldjordKit.sf2')).toEqual({ ok: true });
    expect(validateSf2FileName('VintageKeys.SF3')).toEqual({ ok: true });

    const r7z = validateSf2FileName('DrumKit.7z');
    expect(r7z.ok).toBe(false);
    expect(r7z.error?.toLowerCase()).toContain('extract');
    expect(r7z.error).toContain('.7z');

    const rZip = validateSf2FileName('SoundFont.zip');
    expect(rZip.ok).toBe(false);
    expect(rZip.error).toContain('.zip');

    const rRar = validateSf2FileName('BassPack.rar');
    expect(rRar.ok).toBe(false);
    expect(rRar.error).toContain('.rar');

    const rTar = validateSf2FileName('Archive.tar');
    expect(rTar.ok).toBe(false);
    expect(rTar.error).toContain('.tar');

    const rGz = validateSf2FileName('Archive.gz');
    expect(rGz.ok).toBe(false);
    expect(rGz.error).toContain('.gz');
  });

  it('persists and updates selectedPreset metadata per SF2 slot without losing binary data (TASK-006)', async () => {
    const drumBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);
    const saved = await saveSf2('CustomDrum.sf2', drumBytes.buffer, 'drums', {
      bank: 0,
      program: 0,
      name: 'Indie Kit',
    });
    expect(saved.selectedPreset).toEqual({ bank: 0, program: 0, name: 'Indie Kit' });

    const meta1 = await getSf2Metadata('drums');
    expect(meta1?.selectedPreset).toEqual({ bank: 0, program: 0, name: 'Indie Kit' });

    const updated = await updateSf2SelectedPreset('drums', {
      bank: 128,
      program: 2,
      name: 'Room Kit',
    });
    expect(updated?.selectedPreset).toEqual({ bank: 128, program: 2, name: 'Room Kit' });

    const reloaded = await loadSf2('drums');
    expect(reloaded?.selectedPreset).toEqual({ bank: 128, program: 2, name: 'Room Kit' });
    expect(Array.from(new Uint8Array(reloaded!.data))).toEqual(Array.from(drumBytes));
  });

  it('supports zero-config fallback playback cleanly when no .sf2 is loaded', async () => {
    const engine = new SoundEngine();
    const preset = BUILT_IN_PRESETS[0];

    engine.setSequenceConfig({
      timeSig: '6/8',
      bpm: 120,
      key: 'C',
      bars: 4,
      swing: 12,
      humanize: 35,
      chords: preset.chords,
      drums: preset.drums68,
      bass: preset.bass68,
      synth: preset.synth68,
      bassPatch: 'finger-bass',
      keysPatch: 'clean-guitar',
    });

    await engine.play();
    expect(engine.isPlaying()).toBe(true);
    expect(['SAMPLE', 'SYNTH']).toContain(engine.getMode());

    engine.stop();
    expect(engine.isPlaying()).toBe(false);

    await engine.unloadSoundFont();
    expect(['SAMPLE', 'SYNTH']).toContain(engine.getMode());
  });
});
