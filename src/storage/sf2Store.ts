const DB_NAME = 'midi-blender-studio-sf2';
const DB_VERSION = 1;
const STORE_NAME = 'soundfonts';
const ACTIVE_KEY = 'active-sf2';

export type Sf2Slot = 'master' | 'drums' | 'bass' | 'keys';
export const SF2_SLOTS: readonly Sf2Slot[] = ['master', 'drums', 'bass', 'keys'];
export const SF2_RAM_WARNING_BYTES = 200 * 1024 * 1024; // 200 MB iPad Safari RAM guard

export interface Sf2PresetSelection {
  bank: number;
  program: number;
  name?: string;
}

export interface Sf2FileValidationResult {
  ok: boolean;
  error?: string;
}

const ARCHIVE_EXTENSIONS = ['.7z', '.zip', '.rar', '.tar', '.gz', '.tgz'];
const VALID_SF2_EXTENSIONS = ['.sf2', '.sf3'];

/**
 * Validates an uploaded SoundFont filename before attempting to save/load it.
 * Rejects compressed archives (.7z, .zip, .rar, .tar, .gz, .tgz) with a clear
 * instruction to extract the .sf2 / .sf3 file first on iPad.
 */
export function validateSf2FileName(fileName: string): Sf2FileValidationResult {
  const trimmed = fileName.trim();
  const baseName = trimmed.split(/[/\\]/).pop() ?? trimmed;
  const lower = baseName.toLowerCase();

  for (const ext of ARCHIVE_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return {
        ok: false,
        error: `"${baseName}" is a compressed archive (${ext}). Please extract the .sf2 or .sf3 file first (e.g. in iPad Files app) before loading.`,
      };
    }
  }

  if (VALID_SF2_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return { ok: true };
  }

  return {
    ok: false,
    error: `"${baseName}" is not a valid SoundFont file. Please select an extracted .sf2 or .sf3 file.`,
  };
}

function slotKey(slot: Sf2Slot): string {
  return slot === 'master' ? ACTIVE_KEY : `slot-${slot}`;
}

export type Sf2TrackSlot = 'drums' | 'bass' | 'keys';

export interface Sf2Metadata {
  slot?: Sf2Slot;
  name: string;
  size: number;
  updatedAt: number;
  selectedPreset?: Sf2PresetSelection;
  masterTrackPresets?: Partial<Record<Sf2TrackSlot, Sf2PresetSelection | null>>;
}

export interface Sf2Record extends Sf2Metadata {
  id: string;
  data: ArrayBuffer;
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
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function saveSf2(
  name: string,
  data: ArrayBuffer,
  slot: Sf2Slot = 'master',
  selectedPreset?: Sf2PresetSelection
): Promise<Sf2Metadata> {
  const db = await openDatabase();
  const copy = data.slice(0);
  const record: Sf2Record = {
    id: slotKey(slot),
    slot,
    name,
    size: copy.byteLength,
    data: copy,
    updatedAt: Date.now(),
    ...(selectedPreset ? { selectedPreset } : {}),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve({
        slot,
        name: record.name,
        size: record.size,
        updatedAt: record.updatedAt,
        ...(record.selectedPreset ? { selectedPreset: record.selectedPreset } : {}),
      });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save SoundFont to IndexedDB.'));
    };
  });
}

function buildMetadata(record: Sf2Record, fallbackSlot: Sf2Slot): Sf2Metadata {
  return {
    slot: record.slot ?? fallbackSlot,
    name: record.name,
    size: record.size,
    updatedAt: record.updatedAt,
    ...(record.selectedPreset ? { selectedPreset: record.selectedPreset } : {}),
    ...(record.masterTrackPresets && Object.keys(record.masterTrackPresets).length > 0
      ? { masterTrackPresets: { ...record.masterTrackPresets } }
      : {}),
  };
}

export async function updateSf2SelectedPreset(
  slot: Sf2Slot,
  selectedPreset: Sf2PresetSelection | undefined
): Promise<Sf2Metadata | null> {
  const existing = await loadSf2(slot);
  if (!existing) return null;

  const db = await openDatabase();
  const updated: Sf2Record = {
    ...existing,
    updatedAt: Date.now(),
  };
  if (selectedPreset) {
    updated.selectedPreset = {
      bank: selectedPreset.bank,
      program: selectedPreset.program,
      ...(selectedPreset.name !== undefined ? { name: selectedPreset.name } : {}),
    };
  } else {
    delete updated.selectedPreset;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(updated);
    tx.oncomplete = () => {
      db.close();
      resolve(buildMetadata(updated, slot));
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to update SoundFont preset selection.'));
    };
  });
}

export async function updateMasterTrackPreset(
  track: Sf2TrackSlot,
  selectedPreset: Sf2PresetSelection | null
): Promise<Sf2Metadata | null> {
  const existing = await loadSf2('master');
  if (!existing) return null;

  const nextMasterTrackPresets: Partial<Record<Sf2TrackSlot, Sf2PresetSelection | null>> = {
    ...(existing.masterTrackPresets ?? {}),
  };
  if (selectedPreset) {
    nextMasterTrackPresets[track] = {
      bank: selectedPreset.bank,
      program: selectedPreset.program,
      ...(selectedPreset.name !== undefined ? { name: selectedPreset.name } : {}),
    };
  } else {
    delete nextMasterTrackPresets[track];
  }

  const db = await openDatabase();
  const updated: Sf2Record = {
    ...existing,
    updatedAt: Date.now(),
  };
  if (Object.keys(nextMasterTrackPresets).length > 0) {
    updated.masterTrackPresets = nextMasterTrackPresets;
  } else {
    delete updated.masterTrackPresets;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(updated);
    tx.oncomplete = () => {
      db.close();
      resolve(buildMetadata(updated, 'master'));
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to update Master track preset selection.'));
    };
  });
}

export async function loadSf2(slot: Sf2Slot = 'master'): Promise<Sf2Record | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(slotKey(slot));
    req.onsuccess = () => {
      db.close();
      const result = req.result as Sf2Record | undefined;
      resolve(result ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read SoundFont from IndexedDB.'));
    };
  });
}

export async function getSf2Metadata(
  slot: Sf2Slot = 'master'
): Promise<Sf2Metadata | null> {
  const record = await loadSf2(slot);
  if (!record) return null;
  return buildMetadata(record, slot);
}

export async function getAllSf2Metadata(): Promise<Record<Sf2Slot, Sf2Metadata | null>> {
  const entries = await Promise.all(
    SF2_SLOTS.map(async (slot) => [slot, await getSf2Metadata(slot)] as const)
  );
  return {
    master: entries.find(([s]) => s === 'master')?.[1] ?? null,
    drums: entries.find(([s]) => s === 'drums')?.[1] ?? null,
    bass: entries.find(([s]) => s === 'bass')?.[1] ?? null,
    keys: entries.find(([s]) => s === 'keys')?.[1] ?? null,
  };
}

export function getTotalSf2Bytes(
  meta: Partial<Record<Sf2Slot, Sf2Metadata | null>>
): number {
  let total = 0;
  for (const slot of SF2_SLOTS) {
    const size = meta[slot]?.size;
    if (typeof size === 'number' && Number.isFinite(size) && size > 0) {
      total += size;
    }
  }
  return total;
}

export async function clearSf2(slot: Sf2Slot = 'master'): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(slotKey(slot));
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear SoundFont from IndexedDB.'));
    };
  });
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
