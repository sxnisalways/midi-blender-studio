const DB_NAME = 'midi-blender-studio-sf2';
const DB_VERSION = 1;
const STORE_NAME = 'soundfonts';
const ACTIVE_KEY = 'active-sf2';

export interface Sf2Metadata {
  name: string;
  size: number;
  updatedAt: number;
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

export async function saveSf2(name: string, data: ArrayBuffer): Promise<Sf2Metadata> {
  const db = await openDatabase();
  const copy = data.slice(0);
  const record: Sf2Record = {
    id: ACTIVE_KEY,
    name,
    size: copy.byteLength,
    data: copy,
    updatedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve({
        name: record.name,
        size: record.size,
        updatedAt: record.updatedAt,
      });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save SoundFont to IndexedDB.'));
    };
  });
}

export async function loadSf2(): Promise<Sf2Record | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(ACTIVE_KEY);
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

export async function getSf2Metadata(): Promise<Sf2Metadata | null> {
  const record = await loadSf2();
  if (!record) return null;
  return {
    name: record.name,
    size: record.size,
    updatedAt: record.updatedAt,
  };
}

export async function clearSf2(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(ACTIVE_KEY);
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
