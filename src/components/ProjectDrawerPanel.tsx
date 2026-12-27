import { useRef, useState } from 'react';
import {
  FileDown,
  FileUp,
  FolderOpen,
  Save,
  Trash2,
} from 'lucide-react';
import { getTotalSongBars } from '../data/songSections';
import type { ProjectRecord } from '../storage/projectStore';

interface ProjectDrawerPanelProps {
  projects: ProjectRecord[];
  projectStatus: string | null;
  onSaveProject: (name: string) => void;
  onLoadProject: (project: ProjectRecord) => void;
  onDeleteProject: (id: string) => void;
  onExportProjectJson: (project: ProjectRecord) => void;
  onImportProjectJson: (file: File) => void;
}

export function ProjectDrawerPanel({
  projects,
  projectStatus,
  onSaveProject,
  onLoadProject,
  onDeleteProject,
  onExportProjectJson,
  onImportProjectJson,
}: ProjectDrawerPanelProps) {
  const [name, setName] = useState<string>('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleSave = () => {
    const trimmed = name.trim() || `Song ${projects.length + 1}`;
    onSaveProject(trimmed);
    setName('');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-[#38BDF8]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
            Saved Projects (IndexedDB)
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {projectStatus && (
            <span
              data-testid="project-status"
              className="font-lcd rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2 py-1 text-[11px] text-[#7DD3FC]"
            >
              {projectStatus}
            </span>
          )}

          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportProjectJson(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            data-testid="import-project-btn"
            onClick={() => importRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#232326] px-3 text-xs font-medium text-[#F8FAFC] transition hover:border-[#38BDF8]/60"
          >
            <FileUp className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>Import .json</span>
          </button>
        </div>
      </div>

      {/* Save Current Project Row */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          data-testid="project-name-input"
          aria-label="Project name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSave();
          }}
          placeholder="Project name (e.g. Midnight Dream-Pop)"
          className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-white/[0.09] bg-[#111214] px-3 text-xs text-[#F8FAFC] placeholder:text-[#71717A] focus:border-[#38BDF8] focus:outline-none"
        />
        <button
          type="button"
          data-testid="save-project-btn"
          onClick={handleSave}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 text-xs font-bold text-[#082F49] transition hover:bg-[#0EA5E9] active:scale-95"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Save Project</span>
        </button>
      </div>

      {/* Saved Projects List */}
      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.09] bg-[#111214] px-4 py-6 text-center text-xs text-[#A1A1AA]">
          No saved projects yet. Save your current sections, chords, mixer, and tempo above.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {projects.map((proj) => {
            const totalBars = getTotalSongBars(proj.sections);
            return (
              <div
                key={proj.id}
                data-testid="project-item"
                className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.09] bg-[#232326] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-[#F8FAFC]">
                    {proj.name}
                  </div>
                  <div className="font-lcd mt-0.5 text-[10px] text-[#A1A1AA]">
                    {proj.timeSig} · {proj.bpm} BPM{proj.halfTime ? ' (0.5x)' : ''} ·{' '}
                    {proj.key} · {proj.sections.length} sec ({totalBars} bars)
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid="load-project-btn"
                    onClick={() => onLoadProject(proj)}
                    className="min-h-[44px] rounded-lg border border-[#22C55E]/50 bg-[#22C55E]/15 px-2.5 text-xs font-semibold text-[#22C55E] transition hover:bg-[#22C55E]/25"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    data-testid="export-project-btn"
                    aria-label={`Export ${proj.name} JSON`}
                    onClick={() => onExportProjectJson(proj)}
                    className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-white/[0.09] bg-[#111214] text-[#A855F7] transition hover:border-[#A855F7]/60"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="delete-project-btn"
                    aria-label={`Delete ${proj.name}`}
                    onClick={() => onDeleteProject(proj.id)}
                    className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-white/[0.09] bg-[#111214] text-rose-300 transition hover:border-rose-500/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
