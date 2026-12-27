import type { GrooveFeelId } from '../audio/humanizer';
import {
  BassPatchId,
  BassStep,
  cloneDrumPattern,
  DrumPattern,
  KeysPatchId,
  MusicalKey,
  SynthStep,
  TimeSignature,
} from '../data/styleDna';
import type { TrackId } from '../midi/patternEngine';

const DB_NAME = 'midi-blender-studio-stems';
const DB_VERSION = 1;
const STORE_NAME = 'stems';

export interface DrumsStemPayload {
  pattern: DrumPattern;
  grooveFeel: GrooveFeelId;
  humanize: number;
  swing: number;
  autoFill: boolean;
}

export interface BassStemPayload {
  steps: BassStep[];
  patch: BassPatchId;
  grooveFeel: GrooveFeelId;
  humanize: number;
  swing: number;
}

export interface KeysStemPayload {
  steps: SynthStep[];
  chords: string[];
  patch: KeysPatchId;
  grooveFeel: GrooveFeelId;
  humanize: number;
  swing: number;
}

interface StemBase {
  id: string;
  name: string;
  timeSig: TimeSignature;
  bpm: number;
  key: MusicalKey;
  sourcePresetName?: string;
  createdAt: number;
}

export type StemRecord =
  | (StemBase & { track: 'drums'; payload: DrumsStemPayload })
  | (StemBase & { track: 'bass'; payload: BassStemPayload })
  | (StemBase & { track: 'keys'; payload: KeysStemPayload });

export type NewStemInput =
  | (Omit<StemBase, 'id' | 'createdAt'> & { track: 'drums'; payload: DrumsStemPayload })
  | (Omit<StemBase, 'id' | 'createdAt'> & { track: 'bass'; payload: BassStemPayload })
  | (Omit<StemBase, 'id' | 'createdAt'> & { track: 'keys'; payload: KeysStemPayload });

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
      reject(request.error ?? new Error('Failed to open Stem IndexedDB.'));
  });
}

function makeStemId(track: TrackId): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `stem-${track}-${Date.now()}-${rand}`;
}

function cloneStemRecord(input: NewStemInput & { id?: string }): StemRecord {
  const base: StemBase = {
    id: input.id ?? makeStemId(input.track),
    name: input.name.trim() || `${input.track.toUpperCase()} Stem`,
    timeSig: input.timeSig,
    bpm: input.bpm,
    key: input.key,
    ...(input.sourcePresetName ? { sourcePresetName: input.sourcePresetName } : {}),
    createdAt: Date.now(),
  };

  if (input.track === 'drums') {
    return {
      ...base,
      track: 'drums',
      payload: {
        pattern: cloneDrumPattern(input.payload.pattern),
        grooveFeel: input.payload.grooveFeel,
        humanize: input.payload.humanize,
        swing: input.payload.swing,
        autoFill: input.payload.autoFill,
      },
    };
  }
  if (input.track === 'bass') {
    return {
      ...base,
      track: 'bass',
      payload: {
        steps: input.payload.steps.map((s) => ({ ...s })),
        patch: input.payload.patch,
        grooveFeel: input.payload.grooveFeel,
        humanize: input.payload.humanize,
        swing: input.payload.swing,
      },
    };
  }
  return {
    ...base,
    track: 'keys',
    payload: {
      steps: input.payload.steps.map((s) => ({ ...s })),
      chords: [...input.payload.chords],
      patch: input.payload.patch,
      grooveFeel: input.payload.grooveFeel,
      humanize: input.payload.humanize,
      swing: input.payload.swing,
    },
  };
}

export async function saveStem(input: NewStemInput & { id?: string }): Promise<StemRecord> {
  const db = await openDatabase();
  const record = cloneStemRecord(input);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save stem to IndexedDB.'));
    };
  });
}

export async function listStems(trackFilter?: TrackId): Promise<StemRecord[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as StemRecord[] | undefined) ?? [];
      const filtered = trackFilter ? rows.filter((r) => r.track === trackFilter) : rows;
      filtered.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
      resolve(filtered);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to list stems from IndexedDB.'));
    };
  });
}

export async function getStem(id: string): Promise<StemRecord | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StemRecord | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read stem from IndexedDB.'));
    };
  });
}

export async function deleteStem(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete stem from IndexedDB.'));
    };
  });
}

export async function clearAllStems(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear stems from IndexedDB.'));
    };
  });
}
