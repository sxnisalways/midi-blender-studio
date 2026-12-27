import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS } from '../src/data/styleDna';
import { createStarterSections } from '../src/data/songSections';
import {
  deleteProject,
  exportProjectJson,
  getProject,
  importProjectJson,
  listProjects,
  saveProject,
} from '../src/storage/projectStore';

describe('projectStore IndexedDB CRUD & JSON Backup (TASK-004)', () => {
  it('saves, lists, reads, exports/imports, and deletes projects', async () => {
    const sections = createStarterSections(BUILT_IN_PRESETS[0], '6/8');
    const saved = await saveProject({
      name: 'Midnight Test Song',
      timeSig: '6/8',
      bpm: 118,
      halfTime: true,
      key: 'C',
      grooveFeel: 'laid-back-68',
      humanize: 42,
      swing: 14,
      sections,
      mixer: {
        drums: { volume: 90, muted: false, solo: false },
        bass: { volume: 82, muted: false, solo: false },
        keys: { volume: 76, muted: false, solo: false },
      },
      patches: { bass: 'finger-bass', keys: 'clean-guitar' },
      playbackMode: 'song',
    });

    expect(saved.id).toBeTruthy();
    const list = await listProjects();
    expect(list.some((p) => p.id === saved.id)).toBe(true);

    const fetched = await getProject(saved.id);
    expect(fetched?.name).toBe('Midnight Test Song');
    expect(fetched?.sections).toHaveLength(3);
    expect(fetched?.playbackMode).toBe('song');
    expect(fetched?.halfTime).toBe(true);

    const json = exportProjectJson(saved);
    const imported = importProjectJson(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.project.bpm).toBe(118);
      expect(imported.project.sections).toHaveLength(3);
    }

    await deleteProject(saved.id);
    const afterDelete = await getProject(saved.id);
    expect(afterDelete).toBeNull();
  });
});
