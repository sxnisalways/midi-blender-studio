import { Download, FileAudio, Loader2, Music, Timer, X } from 'lucide-react';
import type { TrackId } from '../midi/patternEngine';
import type { MusicalKey, TimeSignature } from '../data/styleDna';

interface ExportModalProps {
  isOpen: boolean;
  timeSig: TimeSignature;
  musicalKey: MusicalKey;
  bpm: number;
  totalBars: number;
  includeCountIn: boolean;
  renderingTarget: TrackId | 'all' | null;
  onToggleCountIn: () => void;
  onExportFullMidi: () => void;
  onExportTrackMidi: (track: TrackId) => void;
  onExportWav: (target: TrackId | 'all') => void;
  onClose: () => void;
}

export function ExportModal({
  isOpen,
  timeSig,
  musicalKey,
  bpm,
  totalBars,
  includeCountIn,
  renderingTarget,
  onToggleCountIn,
  onExportFullMidi,
  onExportTrackMidi,
  onExportWav,
  onClose,
}: ExportModalProps) {
  if (!isOpen) return null;

  const isBusy = renderingTarget !== null;

  return (
    <div
      data-testid="export-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Export MIDI and Audio Stems"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 pt-14 backdrop-blur-sm sm:p-6 sm:pt-20"
    >
      <div className="studio-glass w-full max-w-[640px] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#14161B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#181A20] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#22C55E]/20 text-[#4ADE80]">
              <Download className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#F8FAFC]">Export Studio Files</h2>
              <p className="font-lcd text-[10px] text-[#9BA1AE]">
                {timeSig} · Key {musicalKey} · {bpm} BPM · {totalBars} bars
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="export-modal-close"
            aria-label="Close Export modal"
            disabled={isBusy}
            onClick={onClose}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#0E0F12] text-[#D4D8E1] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-4">
          {/* MIDI Section */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
            <div className="flex items-center gap-2">
              <Music className="h-4 w-4 text-[#3B9EDB]" />
              <span className="font-lcd text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                MIDI Files (.mid)
              </span>
              <span className="font-lcd ml-auto text-[10px] text-[#8C93A3]">SMF Type 1</span>
            </div>

            <button
              type="button"
              data-testid="export-mid-btn"
              onClick={onExportFullMidi}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#3B9EDB]/50 bg-[#3B9EDB]/15 px-4 text-xs font-bold text-[#7CC7F2] transition hover:bg-[#3B9EDB]/25 active:scale-[0.99]"
            >
              <Download className="h-4 w-4" />
              <span>Full Song .mid (Drums + Bass + Keys)</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              {(['drums', 'bass', 'keys'] as TrackId[]).map((track) => (
                <button
                  key={track}
                  type="button"
                  data-testid={`export-mid-${track}-btn`}
                  onClick={() => onExportTrackMidi(track)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#191B21] px-2 text-xs font-semibold capitalize text-[#D4D8E1] transition hover:border-white/25 hover:text-white active:scale-95"
                >
                  <Download className="h-3.5 w-3.5 opacity-75" />
                  <span>{track}.mid</span>
                </button>
              ))}
            </div>
          </div>

          {/* Audio WAV Section */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileAudio className="h-4 w-4 text-[#22C55E]" />
                <span className="font-lcd text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                  Audio Backing (.wav)
                </span>
              </div>
              <span className="font-lcd text-[10px] text-[#8C93A3]">
                44.1 kHz · 16-bit Stereo PCM
              </span>
            </div>

            <button
              type="button"
              data-testid="export-wav-countin-toggle"
              aria-pressed={includeCountIn}
              onClick={onToggleCountIn}
              className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 text-xs font-semibold transition ${
                includeCountIn
                  ? 'border-[#D9912A]/80 bg-[#D9912A]/15 text-[#FDE68A]'
                  : 'border-white/[0.09] bg-[#191B21] text-[#D4D8E1] hover:border-white/20'
              }`}
            >
              <span className="flex items-center gap-2">
                <Timer className="h-4 w-4" />
                <span>Include 1-Bar Count-In (Woodblock)</span>
              </span>
              <span className="font-lcd text-[10px] font-bold">
                {includeCountIn ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              data-testid="export-wav-mix-btn"
              disabled={isBusy}
              onClick={() => onExportWav('all')}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] px-4 text-xs font-bold text-[#052E16] shadow-[0_0_16px_rgba(34,197,94,0.28)] transition hover:bg-[#16A34A] active:scale-[0.99] disabled:opacity-60"
            >
              {renderingTarget === 'all' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Rendering Full Backing .wav…</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Full Backing Mix (.wav)</span>
                </>
              )}
            </button>

            <div className="grid grid-cols-3 gap-2">
              {(['drums', 'bass', 'keys'] as TrackId[]).map((track) => (
                <button
                  key={track}
                  type="button"
                  data-testid={`export-wav-${track}-btn`}
                  disabled={isBusy}
                  onClick={() => onExportWav(track)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#191B21] px-2 text-xs font-semibold capitalize text-[#D4D8E1] transition hover:border-[#22C55E]/60 hover:text-white active:scale-95 disabled:opacity-50"
                >
                  {renderingTarget === track ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22C55E]" />
                  ) : (
                    <Download className="h-3.5 w-3.5 opacity-75" />
                  )}
                  <span>{track}.wav</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
