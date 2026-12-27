import type { GrooveFeelId } from '../audio/humanizer';
import { cloneSongSections, PlaybackMode, SongSection } from '../data/songSections';
import type {
  BassPatchId,
  KeysPatchId,
  MusicalKey,
  TimeSignature,
} from '../data/styleDna';
import type { TrackId, TrackMixerState } from '../midi/patternEngine';

const DB_NAME = 'midi-blender-studio-projects';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

export interface ProjectSnapshot {
  timeSig: TimeSignature;
  bpm: number;
  halfTime: boolean;
  key: MusicalKey;
  grooveFeel: GrooveFeelId;
  humanize: number;
  swing: number;
  sections: SongSection[];
  mixer: Record<TrackId, TrackMixerState>;
  patches: {
    bass: BassPatchId;
    keys: KeysPatchId;
  };
  playbackMode: PlaybackMode;
}

export interface ProjectRecord extends ProjectSnapshot {
  id: string;
  name: string;
  updatedAt: number;
}

export interface SaveProjectInput extends ProjectSnapshot {
  id?: string;
  name: string;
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
      reject(request.error ?? new Error('Failed to open Project IndexedDB.'));
  });
}

function makeProjectId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `proj-${Date.now()}-${rand}`;
}

function cloneMixer(mixer: Record<TrackId, TrackMixerState>): Record<TrackId, TrackMixerState> {
  return {
    drums: { ...mixer.drums },
    bass: { ...mixer.bass },
    keys: { ...mixer.keys },
  };
}

function toRecord(input: SaveProjectInput): ProjectRecord {
  return {
    id: input.id ?? makeProjectId(),
    name: input.name.trim() || 'Untitled Project',
    updatedAt: Date.now(),
    timeSig: input.timeSig,
    bpm: input.bpm,
    halfTime: input.halfTime,
    key: input.key,
    grooveFeel: input.grooveFeel,
    humanize: input.humanize,
    swing: input.swing,
    sections: cloneSongSections(input.sections),
    mixer: cloneMixer(input.mixer),
    patches: {
      bass: input.patches.bass,
      keys: input.patches.keys,
    },
    playbackMode: input.playbackMode,
  };
}

export async function saveProject(input: SaveProjectInput): Promise<ProjectRecord> {
  const db = await openDatabase();
  const record = toRecord(input);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save project to IndexedDB.'));
    };
  });
}

export async function listProjects(): Promise<ProjectRecord[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as ProjectRecord[] | undefined) ?? [];
      rows.sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
      resolve(rows);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to list projects from IndexedDB.'));
    };
  });
}

export async function getProject(id: string): Promise<ProjectRecord | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as ProjectRecord | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read project from IndexedDB.'));
    };
  });
}

export async function deleteProject(id: string): Promise<void> {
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
      reject(tx.error ?? new Error('Failed to delete project from IndexedDB.'));
    };
  });
}

export function exportProjectJson(project: ProjectRecord): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      type: 'midi-blender-studio-project',
      ...project,
    },
    null,
    2
  );
}

export type ImportProjectResult =
  | { ok: true; project: ProjectRecord }
  | { ok: false; error: string };

export function importProjectJson(raw: string): ImportProjectResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: 'Root JSON must be an object.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.timeSig !== '6/8' && obj.timeSig !== '4/4') {
    return { ok: false, error: 'Missing or invalid timeSig.' };
  }
  if (typeof obj.bpm !== 'number' || !Number.isFinite(obj.bpm)) {
    return { ok: false, error: 'Missing or invalid bpm.' };
  }
  if (!Array.isArray(obj.sections) || obj.sections.length < 1) {
    return { ok: false, error: 'Project must contain at least 1 section.' };
  }

  const project: ProjectRecord = {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makeProjectId(),
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Project',
    updatedAt: Date.now(),
    timeSig: obj.timeSig,
    bpm: Math.max(40, Math.min(200, Math.round(obj.bpm))),
    halfTime: Boolean(obj.halfTime),
    key: typeof obj.key === 'string' ? (obj.key as MusicalKey) : 'C',
    grooveFeel:
      obj.grooveFeel === 'tight' || obj.grooveFeel === 'neo-soul' || obj.grooveFeel === 'laid-back-68'
        ? obj.grooveFeel
        : 'laid-back-68',
    humanize: typeof obj.humanize === 'number' ? Math.max(0, Math.min(100, obj.humanize)) : 35,
    swing: typeof obj.swing === 'number' ? Math.max(0, Math.min(100, obj.swing)) : 12,
    sections: cloneSongSections(obj.sections as SongSection[]),
    mixer:
      typeof obj.mixer === 'object' && obj.mixer !== null
        ? (obj.mixer as Record<TrackId, TrackMixerState>)
        : {
            drums: { volume: 88, muted: false, solo: false },
            bass: { volume: 82, muted: false, solo: false },
            keys: { volume: 78, muted: false, solo: false },
          },
    patches:
      typeof obj.patches === 'object' && obj.patches !== null
        ? (obj.patches as { bass: BassPatchId; keys: KeysPatchId })
        : { bass: 'finger-bass', keys: 'clean-guitar' },
    playbackMode: obj.playbackMode === 'song' ? 'song' : 'loop',
  };

  return { ok: true, project };
}
