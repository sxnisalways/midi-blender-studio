const DB_NAME = 'midi-blender-studio-audioloops';
const DB_VERSION = 1;
const STORE_NAME = 'loops';
const ACTIVE_KEY = 'active-audio-loop';

export interface AudioLoopMetadata {
  name: string;
  size: number;
  mimeType: string;
  sourceBpm: number;
  durationSec?: number;
  waveformPeaks?: number[];
  updatedAt: number;
}

export interface AudioLoopRecord extends AudioLoopMetadata {
  id: string;
  data: ArrayBuffer;
}

export interface SaveAudioLoopInput {
  name: string;
  data: ArrayBuffer;
  mimeType?: string;
  sourceBpm?: number;
  durationSec?: number;
  waveformPeaks?: number[];
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open Audio Loop IndexedDB.'));
  });
}

function toMetadata(record: AudioLoopRecord): AudioLoopMetadata {
  return {
    name: record.name,
    size: record.size,
    mimeType: record.mimeType,
    sourceBpm: record.sourceBpm,
    ...(record.durationSec !== undefined ? { durationSec: record.durationSec } : {}),
    ...(record.waveformPeaks ? { waveformPeaks: [...record.waveformPeaks] } : {}),
    updatedAt: record.updatedAt,
  };
}

export async function saveAudioLoop(
  input: SaveAudioLoopInput
): Promise<AudioLoopMetadata> {
  const db = await openDatabase();
  const copy = input.data.slice(0);
  const record: AudioLoopRecord = {
    id: ACTIVE_KEY,
    name: input.name,
    size: copy.byteLength,
    mimeType: input.mimeType ?? 'audio/wav',
    sourceBpm: Math.max(40, Math.min(200, Math.round(input.sourceBpm ?? 120))),
    ...(input.durationSec !== undefined ? { durationSec: input.durationSec } : {}),
    ...(input.waveformPeaks ? { waveformPeaks: [...input.waveformPeaks] } : {}),
    data: copy,
    updatedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(toMetadata(record));
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save Audio Loop to IndexedDB.'));
    };
  });
}

export async function loadAudioLoop(): Promise<AudioLoopRecord | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
    req.onsuccess = () => {
      db.close();
      const result = req.result as AudioLoopRecord | undefined;
      resolve(result ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read Audio Loop from IndexedDB.'));
    };
  });
}

export async function getAudioLoopMetadata(): Promise<AudioLoopMetadata | null> {
  const record = await loadAudioLoop();
  if (!record) return null;
  return toMetadata(record);
}

export async function updateAudioLoopSourceBpm(
  sourceBpm: number
): Promise<AudioLoopMetadata | null> {
  const existing = await loadAudioLoop();
  if (!existing) return null;
  return saveAudioLoop({
    name: existing.name,
    data: existing.data,
    mimeType: existing.mimeType,
    sourceBpm,
    durationSec: existing.durationSec,
    waveformPeaks: existing.waveformPeaks,
  });
}

export async function clearAudioLoop(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear Audio Loop from IndexedDB.'));
    };
  });
}
