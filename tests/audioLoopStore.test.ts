import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAudioLoop,
  getAudioLoopMetadata,
  loadAudioLoop,
  saveAudioLoop,
  updateAudioLoopSourceBpm,
} from '../src/storage/audioLoopStore';

describe('Audio Loop IndexedDB Storage (TASK-003)', () => {
  beforeEach(async () => {
    await clearAudioLoop();
  });

  it('saves, loads binary audio buffer, updates sourceBpm, and clears loop record', async () => {
    expect(await loadAudioLoop()).toBeNull();
    expect(await getAudioLoopMetadata()).toBeNull();

    // Minimal RIFF/WAVE header bytes
    const wavBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
    ]);
    const saved = await saveAudioLoop({
      name: 'landr-68-drums.wav',
      data: wavBytes.buffer,
      mimeType: 'audio/wav',
      sourceBpm: 72,
      durationSec: 6.4,
      waveformPeaks: [0.2, 0.85, 0.5, 1.0],
    });

    expect(saved.name).toBe('landr-68-drums.wav');
    expect(saved.size).toBe(wavBytes.byteLength);
    expect(saved.sourceBpm).toBe(72);
    expect(saved.durationSec).toBe(6.4);
    expect(saved.waveformPeaks).toEqual([0.2, 0.85, 0.5, 1.0]);

    const loaded = await loadAudioLoop();
    expect(loaded).not.toBeNull();
    expect(Array.from(new Uint8Array(loaded!.data))).toEqual(Array.from(wavBytes));

    const updated = await updateAudioLoopSourceBpm(84);
    expect(updated?.sourceBpm).toBe(84);
    expect((await getAudioLoopMetadata())?.sourceBpm).toBe(84);

    await clearAudioLoop();
    expect(await loadAudioLoop()).toBeNull();
    expect(await getAudioLoopMetadata()).toBeNull();
  });

  it('clamps sourceBpm within 40-200 range', async () => {
    const buf = new Uint8Array([1, 2, 3, 4]).buffer;
    const low = await saveAudioLoop({ name: 'slow.wav', data: buf, sourceBpm: 15 });
    expect(low.sourceBpm).toBe(40);
    const high = await saveAudioLoop({ name: 'fast.wav', data: buf, sourceBpm: 320 });
    expect(high.sourceBpm).toBe(200);
  });
});
