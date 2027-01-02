import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BASS_STYLE_PROFILES,
  BassPatchId,
  BassStep,
  BassStyleId,
  blendStyleDna,
  BUILT_IN_PRESETS,
  cloneDrumPattern,
  DrumLane,
  DrumPattern,
  getStepsPerBar,
  KEYS_STYLE_PROFILES,
  KeysPatchId,
  KeysStyleId,
  KeysTensionLevel,
  MusicalKey,
  SynthStep,
  THAI_INDIE_FEELS,
  TimeSignature,
} from './data/styleDna';
import {
  ArrangementTemplateId,
  buildArrangedSongSections,
  cloneSongSections,
  createSectionFromSource,
  createStarterSections,
  getNextSectionTemplateName,
  getSectionAtBar,
  getTotalSongBars,
  PlaybackMode,
  reorderSections,
  resizeSectionChords,
  SongSection,
} from './data/songSections';
import type { GrooveFeelId } from './audio/humanizer';
import {
  buildWavFilename,
  downloadWavFile,
  renderSequenceToWavBytes,
} from './audio/wavExporter';
import {
  downloadMidiFile,
  downloadSongMidiFile,
  downloadTrackMidiFile,
  downloadTrackSongMidiFile,
} from './midi/exporter';
import {
  buildPatternSequence,
  buildSongSequence,
  SequenceConfig,
  SongBaseConfig,
  TrackId,
  TrackMixerState,
} from './midi/patternEngine';
import {
  AudioLoopMixerState,
  computeTapTempoBpm,
  EngineMode,
  Sf2PresetOption,
  SoundEngine,
} from './audio/soundEngine';
import {
  clearSf2,
  getAllSf2Metadata,
  getTotalSf2Bytes,
  loadSf2,
  saveSf2,
  SF2_RAM_WARNING_BYTES,
  SF2_SLOTS,
  Sf2Metadata,
  Sf2PresetSelection,
  Sf2Slot,
  Sf2TrackSlot,
  updateMasterTrackPreset,
  updateSf2SelectedPreset,
  validateSf2FileName,
} from './storage/sf2Store';
import {
  AudioLoopMetadata,
  clearAudioLoop,
  getAudioLoopMetadata,
  loadAudioLoop,
  saveAudioLoop,
  updateAudioLoopSourceBpm,
} from './storage/audioLoopStore';
import {
  deleteStem,
  listStems,
  saveStem,
  StemRecord,
} from './storage/stemStore';
import {
  deleteProject,
  exportProjectJson,
  importProjectJson,
  listProjects,
  ProjectRecord,
  saveProject,
} from './storage/projectStore';
import { X } from 'lucide-react';
import { TransportBar } from './components/TransportBar';
import { SectionBar } from './components/SectionBar';
import { SelectedTrackId, TrackTimeline } from './components/TrackTimeline';
import { FocusDrawer } from './components/FocusDrawer';
import { ChordEditor } from './components/ChordEditor';
import { DrumMatrix } from './components/DrumMatrix';
import { BassBoard } from './components/BassBoard';
import { KeysBoard } from './components/KeysBoard';
import { MixerFxRack } from './components/MixerFxRack';
import { StemLibraryPanel } from './components/StemLibraryPanel';
import { ProjectDrawerPanel } from './components/ProjectDrawerPanel';
import { SongBuilderModal } from './components/SongBuilderModal';
import { ExportModal } from './components/ExportModal';

const DEFAULT_PRESET = BUILT_IN_PRESETS[0]; // Mars Loner (6/8, 120 BPM, C Major)
const MAX_HISTORY = 30;

interface HistorySnapshot {
  sections: SongSection[];
  activeSectionId: string;
  grooveFeel: GrooveFeelId;
  humanize: number;
  swing: number;
  bassLockToKick?: boolean;
  bassRhythmMask?: number[] | null;
  keysRhythmMask?: number[] | null;
  keysTension?: KeysTensionLevel;
  keysAutoFill?: boolean;
}

export function App() {
  const [presets] = useState(BUILT_IN_PRESETS);
  const [activePresetId] = useState<string>(DEFAULT_PRESET.id);
  const [blendPresetId] = useState<string>(BUILT_IN_PRESETS[1].id);
  const [blendPct] = useState<number>(0);

  const [timeSig, setTimeSig] = useState<TimeSignature>(DEFAULT_PRESET.defaultSig);
  const [bpm, setBpm] = useState<number>(DEFAULT_PRESET.bpm);
  const [halfTime, setHalfTime] = useState<boolean>(false);
  const [musicalKey, setMusicalKey] = useState<MusicalKey>(DEFAULT_PRESET.key);
  const [bars, setBars] = useState<4 | 8 | 16>(4);
  const [swing, setSwing] = useState<number>(DEFAULT_PRESET.swing);
  const [density, setDensity] = useState<number>(DEFAULT_PRESET.density);

  // Song Sections / Arrangement Mode
  const initialSectionsRef = useRef<SongSection[] | null>(null);
  if (initialSectionsRef.current === null) {
    initialSectionsRef.current = createStarterSections(DEFAULT_PRESET, DEFAULT_PRESET.defaultSig);
  }
  const [sections, setSections] = useState<SongSection[]>(() => initialSectionsRef.current!);
  const [activeSectionId, setActiveSectionId] = useState<string>(
    () => initialSectionsRef.current![1]?.id ?? initialSectionsRef.current![0].id
  );
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('song');
  const [selectedChordBar, setSelectedChordBar] = useState<number | null>(null);

  // Undo / Redo History Stack
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  const [bassPatch, setBassPatch] = useState<BassPatchId>(
    DEFAULT_PRESET.defaultPatches?.bass ?? 'finger-bass'
  );
  const [keysPatch, setKeysPatch] = useState<KeysPatchId>(
    DEFAULT_PRESET.defaultPatches?.keys ?? 'clean-guitar'
  );

  // Per-track overrides for bass/synth stems & DNA blends
  const [bassOverride68, setBassOverride68] = useState<BassStep[] | null>(null);
  const [bassOverride44, setBassOverride44] = useState<BassStep[] | null>(null);
  const [synthOverride68, setSynthOverride68] = useState<SynthStep[] | null>(null);
  const [synthOverride44, setSynthOverride44] = useState<SynthStep[] | null>(null);

  // Mixer state
  const [mixer, setMixer] = useState<Record<TrackId, TrackMixerState>>({
    drums: { volume: 88, muted: false, solo: false },
    bass: { volume: 82, muted: false, solo: false },
    keys: { volume: 78, muted: false, solo: false },
  });

  // Humanizer v2 & FX Rack
  const [grooveFeel, setGrooveFeel] = useState<GrooveFeelId>('laid-back-68');
  const [humanize, setHumanize] = useState<number>(35);
  const [reverb, setReverb] = useState<number>(28);
  const [chorus, setChorus] = useState<number>(22);
  const [tone, setTone] = useState<number>(76);

  // Live-playing helpers: Count-In, Metronome, Tap Tempo
  const [countInEnabled, setCountInEnabled] = useState<boolean>(false);
  const [isCountingIn, setIsCountingIn] = useState<boolean>(false);
  const [countInBeat, setCountInBeat] = useState<number>(1);
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(false);
  const tapTimestampsRef = useRef<number[]>([]);

  // Track view, Bottom Instrument Board & Utility Overlay state
  const [selectedTrack, setSelectedTrack] = useState<SelectedTrackId>('drums');
  const [utilityModal, setUtilityModal] = useState<'projects' | 'stems' | 'fx' | null>(null);
  const [songBuilderOpen, setSongBuilderOpen] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [exportWavCountIn, setExportWavCountIn] = useState<boolean>(false);
  const [wavRenderingTarget, setWavRenderingTarget] = useState<TrackId | 'all' | null>(null);
  const [drawerCollapsed, setDrawerCollapsed] = useState<boolean>(false);
  const [activeFeelId, setActiveFeelId] = useState<string>('slow-68');
  const [mutedDrumLanes, setMutedDrumLanes] = useState<Partial<Record<DrumLane, boolean>>>({});
  const [bassStyle, setBassStyle] = useState<BassStyleId>('root-steady');
  const [keysStyle, setKeysStyle] = useState<KeysStyleId>('pad-sustain');
  const [bassLockToKick, setBassLockToKick] = useState<boolean>(false);
  const [bassRhythmMask, setBassRhythmMask] = useState<number[] | null>(null);
  const [keysRhythmMask, setKeysRhythmMask] = useState<number[] | null>(null);
  const [keysTension, setKeysTension] = useState<KeysTensionLevel>('warm');
  const [keysAutoFill, setKeysAutoFill] = useState<boolean>(true);

  // Transport & playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentBar, setCurrentBar] = useState<number>(0);
  const [songBar, setSongBar] = useState<number>(0);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [engineMode, setEngineMode] = useState<EngineMode>('SAMPLE');

  // Per-track SF2 persistence, Audio Loop, Stems & Projects state
  const [sf2MetaBySlot, setSf2MetaBySlot] = useState<Record<Sf2Slot, Sf2Metadata | null>>({
    master: null,
    drums: null,
    bass: null,
    keys: null,
  });
  const [sf2PresetsBySlot, setSf2PresetsBySlot] = useState<Record<Sf2Slot, Sf2PresetOption[]>>({
    master: [],
    drums: [],
    bass: [],
    keys: [],
  });
  const [masterTrackPresets, setMasterTrackPresets] = useState<
    Partial<Record<Sf2TrackSlot, Sf2PresetSelection | null>>
  >({});
  const [sf2UploadError, setSf2UploadError] = useState<string | null>(null);
  const [sf2LoadingSlot, setSf2LoadingSlot] = useState<Sf2Slot | null>(null);
  const [sf2StatusBySlot, setSf2StatusBySlot] = useState<Partial<Record<Sf2Slot, string>>>({});
  const [audioLoopMeta, setAudioLoopMeta] = useState<AudioLoopMetadata | null>(null);
  const [audioLoopLoading, setAudioLoopLoading] = useState<boolean>(false);
  const [audioLoopMixer, setAudioLoopMixer] = useState<AudioLoopMixerState>({
    volume: 85,
    muted: false,
    solo: false,
    sourceBpm: DEFAULT_PRESET.bpm,
    syncBpm: true,
  });
  const audioLoopHydratedRef = useRef<boolean>(false);
  const [stems, setStems] = useState<StemRecord[]>([]);
  const [stemStatus, setStemStatus] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectStatus, setProjectStatus] = useState<string | null>(null);

  const engineRef = useRef<SoundEngine | null>(null);
  const stemTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const projectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sectionsRef = useRef<SongSection[]>(sections);
  const playbackModeRef = useRef<PlaybackMode>(playbackMode);

  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);

  useEffect(() => {
    playbackModeRef.current = playbackMode;
  }, [playbackMode]);

  const flashStemStatus = useCallback((msg: string) => {
    setStemStatus(msg);
    if (stemTimerRef.current) clearTimeout(stemTimerRef.current);
    stemTimerRef.current = setTimeout(() => setStemStatus(null), 2600);
  }, []);

  const flashProjectStatus = useCallback((msg: string) => {
    setProjectStatus(msg);
    if (projectTimerRef.current) clearTimeout(projectTimerRef.current);
    projectTimerRef.current = setTimeout(() => setProjectStatus(null), 2800);
  }, []);

  const activeSection = useMemo(
    () => sections.find((s) => s.id === activeSectionId) ?? sections[0],
    [sections, activeSectionId]
  );

  const pushHistory = useCallback(() => {
    const snap: HistorySnapshot = {
      sections: cloneSongSections(sections),
      activeSectionId,
      grooveFeel,
      humanize,
      swing,
      bassLockToKick,
      bassRhythmMask: bassRhythmMask ? [...bassRhythmMask] : null,
      keysRhythmMask: keysRhythmMask ? [...keysRhythmMask] : null,
      keysTension,
      keysAutoFill,
    };
    setUndoStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
    setRedoStack([]);
  }, [sections, activeSectionId, grooveFeel, humanize, swing, bassLockToKick, bassRhythmMask, keysRhythmMask, keysTension, keysAutoFill]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r.slice(-(MAX_HISTORY - 1)),
        {
          sections: cloneSongSections(sections),
          activeSectionId,
          grooveFeel,
          humanize,
          swing,
          bassLockToKick,
          bassRhythmMask: bassRhythmMask ? [...bassRhythmMask] : null,
          keysRhythmMask: keysRhythmMask ? [...keysRhythmMask] : null,
          keysTension,
          keysAutoFill,
        },
      ]);
      setSections(cloneSongSections(last.sections));
      setActiveSectionId(last.activeSectionId);
      setGrooveFeel(last.grooveFeel);
      setHumanize(last.humanize);
      setSwing(last.swing);
      if (last.bassLockToKick !== undefined) setBassLockToKick(last.bassLockToKick);
      if (last.bassRhythmMask !== undefined) setBassRhythmMask(last.bassRhythmMask ? [...last.bassRhythmMask] : null);
      if (last.keysRhythmMask !== undefined) setKeysRhythmMask(last.keysRhythmMask ? [...last.keysRhythmMask] : null);
      if (last.keysTension !== undefined) setKeysTension(last.keysTension);
      if (last.keysAutoFill !== undefined) setKeysAutoFill(last.keysAutoFill);
      return prev.slice(0, -1);
    });
  }, [sections, activeSectionId, grooveFeel, humanize, swing, bassLockToKick, bassRhythmMask, keysRhythmMask, keysTension, keysAutoFill]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u.slice(-(MAX_HISTORY - 1)),
        {
          sections: cloneSongSections(sections),
          activeSectionId,
          grooveFeel,
          humanize,
          swing,
          bassLockToKick,
          bassRhythmMask: bassRhythmMask ? [...bassRhythmMask] : null,
          keysRhythmMask: keysRhythmMask ? [...keysRhythmMask] : null,
          keysTension,
          keysAutoFill,
        },
      ]);
      setSections(cloneSongSections(next.sections));
      setActiveSectionId(next.activeSectionId);
      setGrooveFeel(next.grooveFeel);
      setHumanize(next.humanize);
      setSwing(next.swing);
      if (next.bassLockToKick !== undefined) setBassLockToKick(next.bassLockToKick);
      if (next.bassRhythmMask !== undefined) setBassRhythmMask(next.bassRhythmMask ? [...next.bassRhythmMask] : null);
      if (next.keysRhythmMask !== undefined) setKeysRhythmMask(next.keysRhythmMask ? [...next.keysRhythmMask] : null);
      if (next.keysTension !== undefined) setKeysTension(next.keysTension);
      if (next.keysAutoFill !== undefined) setKeysAutoFill(next.keysAutoFill);
      return prev.slice(0, -1);
    });
  }, [sections, activeSectionId, grooveFeel, humanize, swing, bassLockToKick, bassRhythmMask, keysRhythmMask, keysTension, keysAutoFill]);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) ?? presets[0],
    [presets, activePresetId]
  );

  const blendPreset = useMemo(
    () => presets.find((p) => p.id === blendPresetId) ?? presets[0],
    [presets, blendPresetId]
  );

  const blended = useMemo(
    () => blendStyleDna(activePreset, blendPreset, blendPct, timeSig, density),
    [activePreset, blendPreset, blendPct, timeSig, density]
  );

  const expectedLen = getStepsPerBar(timeSig);

  const activeDrums: DrumPattern = useMemo(() => {
    if (activeSection && activeSection.drumPattern.kick.length === expectedLen) {
      return activeSection.drumPattern;
    }
    return blended.drums;
  }, [activeSection, expectedLen, blended.drums]);

  const activeBass = useMemo(() => {
    const override = timeSig === '6/8' ? bassOverride68 : bassOverride44;
    if (override && override.length === expectedLen) {
      return override;
    }
    return blended.bass;
  }, [timeSig, bassOverride68, bassOverride44, expectedLen, blended.bass]);

  const activeSynth = useMemo(() => {
    const override = timeSig === '6/8' ? synthOverride68 : synthOverride44;
    if (override && override.length === expectedLen) {
      return override;
    }
    return blended.synth;
  }, [timeSig, synthOverride68, synthOverride44, expectedLen, blended.synth]);

  const activeChords = useMemo(
    () => (activeSection && activeSection.chords.length > 0 ? activeSection.chords : blended.chords),
    [activeSection, blended.chords]
  );

  const autoFill = activeSection?.autoFill ?? true;

  const updateActiveSection = useCallback(
    (updater: (sec: SongSection) => SongSection, recordHistory = true) => {
      if (recordHistory) pushHistory();
      setSections((prev) =>
        prev.map((s) => (s.id === activeSectionId ? updater(s) : s))
      );
    },
    [activeSectionId, pushHistory]
  );

  const effectiveBassMask = useMemo(() => {
    if (bassRhythmMask && bassRhythmMask.length === expectedLen) {
      return bassRhythmMask;
    }
    if (bassLockToKick) {
      const kick = activeDrums.kick ?? [];
      const hasKick = kick.some((v) => v > 0);
      return Array.from({ length: expectedLen }, (_, i) =>
        hasKick ? ((kick[i] ?? 0) > 0 ? 1 : 0) : i === 0 ? 1 : 0
      );
    }
    const profile = BASS_STYLE_PROFILES.find((p) => p.id === bassStyle);
    const steps = profile
      ? timeSig === '6/8'
        ? profile.steps68
        : profile.steps44
      : activeBass;
    return Array.from({ length: expectedLen }, (_, i) =>
      steps[i] && steps[i].degree !== null && steps[i].velocity > 0 ? 1 : 0
    );
  }, [bassRhythmMask, bassLockToKick, activeDrums.kick, bassStyle, timeSig, activeBass, expectedLen]);

  const effectiveKeysMask = useMemo(() => {
    if (keysRhythmMask && keysRhythmMask.length === expectedLen) {
      return keysRhythmMask;
    }
    const profile = KEYS_STYLE_PROFILES.find((p) => p.id === keysStyle);
    const steps = profile
      ? timeSig === '6/8'
        ? profile.steps68
        : profile.steps44
      : activeSynth;
    return Array.from({ length: expectedLen }, (_, i) =>
      steps[i] && steps[i].trigger && steps[i].velocity > 0 ? 1 : 0
    );
  }, [keysRhythmMask, keysStyle, timeSig, activeSynth, expectedLen]);

  const songBaseConfig: SongBaseConfig = useMemo(
    () => ({
      timeSig,
      bpm,
      halfTime,
      key: musicalKey,
      swing,
      humanize,
      bass: activeBass,
      synth: activeSynth,
      bassPatch,
      keysPatch,
      bassStyle,
      keysStyle,
      keysTension,
      keysAutoFill,
      bassLockToKick,
      bassRhythmMask:
        bassRhythmMask && bassRhythmMask.length === expectedLen ? bassRhythmMask : undefined,
      keysRhythmMask:
        keysRhythmMask && keysRhythmMask.length === expectedLen ? keysRhythmMask : undefined,
      mutedDrumLanes,
      seed: 4201,
      microTimingMs: activePreset.microTimingMs,
      velocityProfile: activePreset.velocityProfile,
      mixer,
      grooveFeel,
      smoothVoiceLeading: true,
    }),
    [
      timeSig,
      bpm,
      halfTime,
      musicalKey,
      swing,
      humanize,
      activeBass,
      activeSynth,
      bassPatch,
      keysPatch,
      bassStyle,
      keysStyle,
      keysTension,
      keysAutoFill,
      bassLockToKick,
      bassRhythmMask,
      keysRhythmMask,
      expectedLen,
      mutedDrumLanes,
      activePreset.microTimingMs,
      activePreset.velocityProfile,
      mixer,
      grooveFeel,
    ]
  );

  const sequenceConfig: SequenceConfig = useMemo(
    () => ({
      ...songBaseConfig,
      bars: playbackMode === 'loop' ? (activeSection?.bars ?? bars) : bars,
      chords: activeChords,
      drums: activeDrums,
      autoFill,
    }),
    [songBaseConfig, playbackMode, activeSection?.bars, bars, activeChords, activeDrums, autoFill]
  );

  const songSequence = useMemo(
    () => buildSongSequence(sections, songBaseConfig),
    [sections, songBaseConfig]
  );

  const totalSongBars = useMemo(() => getTotalSongBars(sections), [sections]);

  const songTimelineSequence = useMemo(
    () => buildSongSequence(sections, { ...songBaseConfig, mixer: undefined }),
    [sections, songBaseConfig]
  );

  // Single source of truth preview sequence (unmuted visual preview for timeline regions)
  const loopTimelineSequence = useMemo(
    () =>
      buildPatternSequence({
        ...sequenceConfig,
        bars: activeSection?.bars ?? bars,
        mixer: undefined,
      }),
    [sequenceConfig, activeSection?.bars, bars]
  );

  const timelineSequence =
    playbackMode === 'song' ? songTimelineSequence : loopTimelineSequence;
  const displayedBars =
    playbackMode === 'song' ? totalSongBars : ((activeSection?.bars ?? 4) as number);

  // Initialize SoundEngine & hydrate persisted IndexedDB stores
  useEffect(() => {
    const engine = new SoundEngine();
    engineRef.current = engine;
    setEngineMode(engine.getMode());

    const offMode = engine.onModeChange((mode) => setEngineMode(mode));
    const offPresets = engine.onPresetListChange((slot, presetList) => {
      setSf2PresetsBySlot((prev) => ({ ...prev, [slot]: presetList }));
    });
    const offStep = engine.onStepChange((bar, step) => {
      if (playbackModeRef.current === 'song') {
        setSongBar(bar);
        const hit = getSectionAtBar(sectionsRef.current, bar);
        if (hit) {
          setActiveSectionId(hit.section.id);
          setCurrentBar(hit.localBar);
        } else {
          setCurrentBar(bar);
        }
      } else {
        setSongBar(bar);
        setCurrentBar(bar);
      }
      setCurrentStep(step);
    });

    let cancelled = false;
    getAllSf2Metadata()
      .then((allMeta) => {
        if (cancelled) return;
        setSf2MetaBySlot(allMeta);
        setMasterTrackPresets(allMeta.master?.masterTrackPresets ?? {});
        const statuses: Partial<Record<Sf2Slot, string>> = {};
        for (const slot of SF2_SLOTS) {
          if (allMeta[slot]) statuses[slot] = 'Saved';
        }
        setSf2StatusBySlot(statuses);
      })
      .catch(() => {});

    getAudioLoopMetadata()
      .then((meta) => {
        if (cancelled || !meta) return;
        setAudioLoopMeta(meta);
        setAudioLoopMixer((prev) => ({ ...prev, sourceBpm: meta.sourceBpm }));
      })
      .catch(() => {});

    listStems()
      .then((rows) => {
        if (!cancelled) setStems(rows);
      })
      .catch(() => {});

    listProjects()
      .then((rows) => {
        if (!cancelled) setProjects(rows);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (stemTimerRef.current) clearTimeout(stemTimerRef.current);
      if (projectTimerRef.current) clearTimeout(projectTimerRef.current);
      offMode();
      offPresets();
      offStep();
      engine.stop();
    };
  }, []);

  // Push live updates into SoundEngine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (playbackMode === 'song') {
      engine.setSongSequence(songSequence, totalSongBars, timeSig, bpm, halfTime);
    } else {
      engine.setSequenceConfig(sequenceConfig);
    }
  }, [playbackMode, songSequence, totalSongBars, timeSig, bpm, halfTime, sequenceConfig]);

  useEffect(() => {
    engineRef.current?.setEffects({ reverb, chorus, tone });
  }, [reverb, chorus, tone]);

  useEffect(() => {
    engineRef.current?.setMixer(mixer);
  }, [mixer]);

  useEffect(() => {
    engineRef.current?.setAudioLoopMixer(audioLoopMixer);
  }, [audioLoopMixer]);

  useEffect(() => {
    engineRef.current?.setPatches(bassPatch, keysPatch);
  }, [bassPatch, keysPatch]);

  useEffect(() => {
    engineRef.current?.setMetronomeEnabled(metronomeEnabled);
  }, [metronomeEnabled]);

  const handleTogglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying || isCountingIn) {
      engine.stop();
      setIsCountingIn(false);
      setIsPlaying(false);
      setCurrentStep(0);
      setCurrentBar(0);
      setSongBar(0);
      return;
    }
    try {
      await engine.ensureAudioReady();
      // Auto-hydrate persisted SF2 slots on first user gesture when AudioContext unlocks
      if (engine.getMode() !== 'SF2') {
        for (const slot of SF2_SLOTS) {
          if (!sf2MetaBySlot[slot]) continue;
          const record = await loadSf2(slot);
          if (record) {
            setSf2LoadingSlot(slot);
            try {
              await engine.loadSoundFontBuffer(
                record.data,
                record.name,
                slot,
                record.selectedPreset
              );
              if (slot === 'master' && record.masterTrackPresets) {
                (['drums', 'bass', 'keys'] as const).forEach((track) => {
                  const override = record.masterTrackPresets?.[track];
                  if (override && !sf2MetaBySlot[track]) {
                    engine.setSlotPreset(
                      track,
                      override.bank,
                      override.program,
                      override.name
                    );
                  }
                });
              }
              setSf2StatusBySlot((prev) => ({ ...prev, [slot]: 'Active' }));
            } catch {
              setSf2StatusBySlot((prev) => ({ ...prev, [slot]: 'Fallback' }));
            } finally {
              setSf2LoadingSlot(null);
            }
          }
        }
      }
      // Auto-hydrate persisted audio loop on first play gesture
      if (audioLoopMeta && !audioLoopHydratedRef.current) {
        const record = await loadAudioLoop();
        if (record) {
          try {
            const decoded = await engine.loadAudioLoopBuffer(record.data);
            audioLoopHydratedRef.current = true;
            setAudioLoopMeta((prev) =>
              prev
                ? {
                    ...prev,
                    durationSec: decoded.durationSec,
                    waveformPeaks: decoded.waveformPeaks,
                  }
                : prev
            );
          } catch {
            // Keep UI metadata intact if decode fails in headless browser
          }
        }
      }

      if (countInEnabled) {
        setIsCountingIn(true);
        setCountInBeat(1);
        const completed = await engine.playCountIn(timeSig, bpm, halfTime, (beat) => {
          setCountInBeat(beat);
        });
        setIsCountingIn(false);
        if (!completed) return;
      }

      if (playbackMode === 'song') {
        engine.setSongSequence(songSequence, totalSongBars, timeSig, bpm, halfTime);
      } else {
        engine.setSequenceConfig(sequenceConfig);
      }
      await engine.play();
      setIsPlaying(true);
    } catch {
      setIsCountingIn(false);
      setIsPlaying(false);
    }
  }, [
    isPlaying,
    isCountingIn,
    countInEnabled,
    timeSig,
    bpm,
    halfTime,
    playbackMode,
    songSequence,
    totalSongBars,
    sequenceConfig,
    sf2MetaBySlot,
    audioLoopMeta,
  ]);

  const handleRewind = useCallback(() => {
    engineRef.current?.rewind();
    setCurrentBar(0);
    setSongBar(0);
    setCurrentStep(0);
  }, []);

  const handleTapTempo = useCallback(() => {
    const res = computeTapTempoBpm(tapTimestampsRef.current, performance.now());
    tapTimestampsRef.current = res.taps;
    if (res.bpm !== null) {
      setBpm(res.bpm);
    }
  }, []);

  const handleSelectTrack = useCallback((track: SelectedTrackId) => {
    setSelectedTrack(track);
    setDrawerCollapsed(false);
  }, []);

  const handleEditChordBar = useCallback((barIndex: number) => {
    setSelectedTrack('keys');
    setSelectedChordBar(barIndex);
    setDrawerCollapsed(false);
  }, []);

  const handleSelectThaiFeel = useCallback(
    (feelId: string) => {
      const feel = THAI_INDIE_FEELS.find((f) => f.id === feelId);
      if (!feel) return;
      pushHistory();
      setActiveFeelId(feel.id);
      setTimeSig(feel.defaultSig);
      setBpm(feel.bpm);
      setSwing(feel.swing);
      setDensity(feel.density);
      setGrooveFeel(feel.recommendedGrooveFeel);
      setBassStyle(feel.recommendedBassStyle);
      setKeysStyle(feel.recommendedKeysStyle);
      if (feel.defaultPatches) {
        setBassPatch(feel.defaultPatches.bass);
        setKeysPatch(feel.defaultPatches.keys);
      }
      const pattern = feel.defaultSig === '6/8' ? feel.drums68 : feel.drums44;
      setSections((prev) =>
        prev.map((s) =>
          s.id === activeSectionId
            ? { ...s, drumPattern: cloneDrumPattern(pattern), density: feel.density }
            : s
        )
      );
      setCurrentStep(0);
    },
    [pushHistory, activeSectionId]
  );

  const handleToggleDrumLaneMute = useCallback((lane: DrumLane) => {
    setMutedDrumLanes((prev) => ({ ...prev, [lane]: !prev[lane] }));
  }, []);

  const handleChangeTimeSig = useCallback(
    (sig: TimeSignature) => {
      if (sig === timeSig) return;
      pushHistory();
      setTimeSig(sig);
      const targetDrums = sig === '6/8' ? activePreset.drums68 : activePreset.drums44;
      setSections((prev) =>
        prev.map((s) => ({
          ...s,
          drumPattern: cloneDrumPattern(targetDrums),
        }))
      );
      setCurrentStep(0);
    },
    [timeSig, activePreset, pushHistory]
  );

  const handleChangeDensity = useCallback(
    (val: number) => {
      setDensity(val);
      const nextBlended = blendStyleDna(activePreset, blendPreset, blendPct, timeSig, val);
      setSections((prev) =>
        prev.map((s) =>
          s.id === activeSectionId
            ? { ...s, density: val, drumPattern: cloneDrumPattern(nextBlended.drums) }
            : s
        )
      );
      setBassOverride68(null);
      setBassOverride44(null);
      setSynthOverride68(null);
      setSynthOverride44(null);
    },
    [activePreset, blendPreset, blendPct, timeSig, activeSectionId]
  );

  const handleTogglePad = useCallback(
    (lane: DrumLane, stepIndex: number) => {
      const current = cloneDrumPattern(activeDrums);
      const val = current[lane][stepIndex] ?? 0;
      const nextVal = val === 0 ? 84 : val < 95 ? 116 : 0;
      current[lane][stepIndex] = nextVal;
      updateActiveSection((sec) => ({ ...sec, drumPattern: current }));
      if (nextVal > 0) {
        engineRef.current?.previewDrumHit(lane, nextVal).catch(() => {});
      }
    },
    [activeDrums, updateActiveSection]
  );

  const handleUpdateChord = useCallback(
    (barIndex: number, chord: string) => {
      updateActiveSection((sec) => {
        const nextChords = resizeSectionChords(sec.chords, sec.bars);
        nextChords[barIndex] = chord;
        return { ...sec, chords: nextChords };
      });
    },
    [updateActiveSection]
  );

  const handleApplyChordList = useCallback(
    (chords: string[]) => {
      updateActiveSection((sec) => {
        const targetBars: 4 | 8 = chords.length > 4 ? 8 : sec.bars;
        return {
          ...sec,
          bars: targetBars,
          chords: resizeSectionChords(chords, targetBars),
        };
      });
    },
    [updateActiveSection]
  );

  // Song Section handlers
  const handleAddSection = useCallback(() => {
    pushHistory();
    const name = getNextSectionTemplateName(sections);
    const created = createSectionFromSource(name, activeSection, activeSection.bars);
    setSections((prev) => [...prev, created]);
    setActiveSectionId(created.id);
    setCurrentBar(0);
  }, [sections, activeSection, pushHistory]);

  const handleDuplicateSection = useCallback(
    (id: string) => {
      const src = sections.find((s) => s.id === id);
      if (!src) return;
      pushHistory();
      const idx = sections.findIndex((s) => s.id === id);
      const copy = createSectionFromSource(`${src.name} 2`, src, src.bars);
      setSections((prev) => {
        const next = [...prev];
        next.splice(idx + 1, 0, copy);
        return next;
      });
      setActiveSectionId(copy.id);
    },
    [sections, pushHistory]
  );

  const handleReorderSection = useCallback(
    (id: string, direction: -1 | 1) => {
      const idx = sections.findIndex((s) => s.id === id);
      if (idx < 0) return;
      const reordered = reorderSections(sections, idx, direction);
      if (reordered === sections) return;
      pushHistory();
      setSections(reordered);
    },
    [sections, pushHistory]
  );

  const handleDeleteSection = useCallback(
    (id: string) => {
      if (sections.length <= 1) return;
      pushHistory();
      const idx = sections.findIndex((s) => s.id === id);
      const next = sections.filter((s) => s.id !== id);
      setSections(next);
      if (activeSectionId === id) {
        const fallback = next[Math.max(0, idx - 1)] ?? next[0];
        setActiveSectionId(fallback.id);
        setCurrentBar(0);
      }
    },
    [sections, activeSectionId, pushHistory]
  );

  const handleToggleSectionBars = useCallback(
    (id: string) => {
      pushHistory();
      setSections((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const nextBars: 4 | 8 = s.bars === 4 ? 8 : 4;
          return {
            ...s,
            bars: nextBars,
            chords: resizeSectionChords(s.chords, nextBars),
          };
        })
      );
      setCurrentBar(0);
    },
    [pushHistory]
  );

  const handleChangeBars = useCallback(
    (nextBars: 4 | 8 | 16) => {
      setBars(nextBars);
      if (nextBars === 4 || nextBars === 8) {
        updateActiveSection((sec) => ({
          ...sec,
          bars: nextBars,
          chords: resizeSectionChords(sec.chords, nextBars),
        }));
      }
      setCurrentBar(0);
    },
    [updateActiveSection]
  );

  const handleChangeGrooveFeel = useCallback(
    (feel: GrooveFeelId) => {
      pushHistory();
      setGrooveFeel(feel);
    },
    [pushHistory]
  );

  const handleChangeTrackMixer = useCallback(
    (track: TrackId, patch: Partial<TrackMixerState>) => {
      setMixer((prev) => ({
        ...prev,
        [track]: { ...prev[track], ...patch },
      }));
    },
    []
  );

  const handleSaveStem = useCallback(
    async (track: TrackId, customName?: string) => {
      const defaultName = `${activePreset.name} ${track.toUpperCase()} (${timeSig})`;
      const name = customName?.trim() || defaultName;
      try {
        if (track === 'drums') {
          await saveStem({
            track: 'drums',
            name,
            timeSig,
            bpm,
            key: musicalKey,
            sourcePresetName: activePreset.name,
            payload: {
              pattern: cloneDrumPattern(activeDrums),
              grooveFeel,
              humanize,
              swing,
              autoFill,
            },
          });
        } else if (track === 'bass') {
          await saveStem({
            track: 'bass',
            name,
            timeSig,
            bpm,
            key: musicalKey,
            sourcePresetName: activePreset.name,
            payload: {
              steps: activeBass.map((s) => ({ ...s })),
              patch: bassPatch,
              grooveFeel,
              humanize,
              swing,
            },
          });
        } else {
          await saveStem({
            track: 'keys',
            name,
            timeSig,
            bpm,
            key: musicalKey,
            sourcePresetName: activePreset.name,
            payload: {
              steps: activeSynth.map((s) => ({ ...s })),
              chords: [...activeChords],
              patch: keysPatch,
              grooveFeel,
              humanize,
              swing,
            },
          });
        }
        const rows = await listStems();
        setStems(rows);
        flashStemStatus(`Saved "${name}"`);
        setUtilityModal('stems');
      } catch {
        flashStemStatus('Failed to save stem');
      }
    },
    [
      activePreset.name,
      timeSig,
      bpm,
      musicalKey,
      activeDrums,
      activeBass,
      activeSynth,
      activeChords,
      bassPatch,
      keysPatch,
      grooveFeel,
      humanize,
      swing,
      autoFill,
      flashStemStatus,
    ]
  );

  const handleLoadStem = useCallback(
    (stem: StemRecord) => {
      pushHistory();
      setTimeSig(stem.timeSig);
      setGrooveFeel(stem.payload.grooveFeel);
      setHumanize(stem.payload.humanize);
      setSwing(stem.payload.swing);

      if (stem.track === 'drums') {
        const cloned = cloneDrumPattern(stem.payload.pattern);
        setSections((prev) =>
          prev.map((s) =>
            s.id === activeSectionId
              ? { ...s, drumPattern: cloned, autoFill: stem.payload.autoFill }
              : s
          )
        );
        setSelectedTrack('drums');
      } else if (stem.track === 'bass') {
        const cloned = stem.payload.steps.map((s) => ({ ...s }));
        if (stem.timeSig === '6/8') setBassOverride68(cloned);
        else setBassOverride44(cloned);
        setBassPatch(stem.payload.patch);
        setSelectedTrack('bass');
      } else {
        const cloned = stem.payload.steps.map((s) => ({ ...s }));
        if (stem.timeSig === '6/8') setSynthOverride68(cloned);
        else setSynthOverride44(cloned);
        setSections((prev) =>
          prev.map((s) =>
            s.id === activeSectionId
              ? { ...s, chords: resizeSectionChords(stem.payload.chords, s.bars) }
              : s
          )
        );
        setKeysPatch(stem.payload.patch);
        setSelectedTrack('keys');
      }
      flashStemStatus(`Mixed "${stem.name}"`);
    },
    [pushHistory, activeSectionId, flashStemStatus]
  );

  const handleDeleteStem = useCallback(
    async (id: string) => {
      try {
        await deleteStem(id);
        const rows = await listStems();
        setStems(rows);
        flashStemStatus('Deleted stem');
      } catch {
        flashStemStatus('Failed to delete stem');
      }
    },
    [flashStemStatus]
  );

  // Project Save/Load/Delete/JSON Backup handlers
  const handleSaveProject = useCallback(
    async (name: string) => {
      try {
        await saveProject({
          name,
          timeSig,
          bpm,
          halfTime,
          key: musicalKey,
          grooveFeel,
          humanize,
          swing,
          sections,
          mixer,
          patches: { bass: bassPatch, keys: keysPatch },
          playbackMode,
        });
        const rows = await listProjects();
        setProjects(rows);
        flashProjectStatus(`Saved "${name}"`);
      } catch {
        flashProjectStatus('Failed to save project');
      }
    },
    [
      timeSig,
      bpm,
      halfTime,
      musicalKey,
      grooveFeel,
      humanize,
      swing,
      sections,
      mixer,
      bassPatch,
      keysPatch,
      playbackMode,
      flashProjectStatus,
    ]
  );

  const handleLoadProject = useCallback(
    (proj: ProjectRecord) => {
      pushHistory();
      setTimeSig(proj.timeSig);
      setBpm(proj.bpm);
      setHalfTime(proj.halfTime);
      setMusicalKey(proj.key);
      setGrooveFeel(proj.grooveFeel);
      setHumanize(proj.humanize);
      setSwing(proj.swing);
      const cloned = cloneSongSections(proj.sections);
      setSections(cloned);
      setActiveSectionId(cloned[0]?.id ?? activeSectionId);
      setMixer(proj.mixer);
      setBassPatch(proj.patches.bass);
      setKeysPatch(proj.patches.keys);
      setPlaybackMode(proj.playbackMode);
      setCurrentBar(0);
      setCurrentStep(0);
      flashProjectStatus(`Loaded "${proj.name}"`);
    },
    [pushHistory, activeSectionId, flashProjectStatus]
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      try {
        await deleteProject(id);
        const rows = await listProjects();
        setProjects(rows);
        flashProjectStatus('Deleted project');
      } catch {
        flashProjectStatus('Failed to delete project');
      }
    },
    [flashProjectStatus]
  );

  const handleExportProjectJson = useCallback(
    (proj: ProjectRecord) => {
      const json = exportProjectJson(proj);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'project';
      a.download = `${slug}-project.json`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      flashProjectStatus(`Exported ${slug}-project.json`);
    },
    [flashProjectStatus]
  );

  const handleImportProjectJson = useCallback(
    async (file: File) => {
      try {
        const raw = await file.text();
        const result = importProjectJson(raw);
        if (!result.ok) {
          flashProjectStatus(`Import error: ${result.error}`);
          return;
        }
        await saveProject(result.project);
        const rows = await listProjects();
        setProjects(rows);
        handleLoadProject(result.project);
      } catch {
        flashProjectStatus('Failed to import project JSON');
      }
    },
    [flashProjectStatus, handleLoadProject]
  );

  const handleLoadSf2File = useCallback(async (file: File, slot: Sf2Slot) => {
    const check = validateSf2FileName(file.name);
    if (!check.ok) {
      setSf2UploadError(check.error ?? 'Unsupported SoundFont file.');
      return;
    }
    setSf2UploadError(null);
    setSf2LoadingSlot(slot);
    setSf2StatusBySlot((prev) => ({ ...prev, [slot]: 'Loading…' }));
    try {
      const buffer = await file.arrayBuffer();
      const meta = await saveSf2(file.name, buffer, slot);
      setSf2MetaBySlot((prev) => ({ ...prev, [slot]: meta }));
      if (slot === 'master') {
        setMasterTrackPresets({});
      } else {
        setMasterTrackPresets((prev) => {
          if (!prev[slot]) return prev;
          const next = { ...prev };
          delete next[slot];
          return next;
        });
        updateMasterTrackPreset(slot, null).catch(() => {});
      }
      if (engineRef.current) {
        await engineRef.current.ensureAudioReady();
        const presets = await engineRef.current.loadSoundFontBuffer(buffer, file.name, slot);
        setSf2PresetsBySlot((prev) => ({ ...prev, [slot]: presets }));
      }
      setSf2StatusBySlot((prev) => ({ ...prev, [slot]: 'Active' }));
    } catch {
      setSf2StatusBySlot((prev) => ({ ...prev, [slot]: 'Saved' }));
    } finally {
      setSf2LoadingSlot(null);
    }
  }, []);

  const handleSelectSf2Preset = useCallback(
    async (slot: Sf2Slot, preset: Sf2PresetOption) => {
      engineRef.current?.setSlotPreset(slot, preset.bank, preset.program, preset.name);
      setSf2MetaBySlot((prev) => {
        const cur = prev[slot];
        if (!cur) return prev;
        return {
          ...prev,
          [slot]: {
            ...cur,
            selectedPreset: {
              bank: preset.bank,
              program: preset.program,
              name: preset.name,
            },
          },
        };
      });
      try {
        await updateSf2SelectedPreset(slot, {
          bank: preset.bank,
          program: preset.program,
          name: preset.name,
        });
      } catch {
        // Non-fatal persistence fallback
      }
    },
    []
  );

  const handleSelectMasterTrackPreset = useCallback(
    async (track: Sf2TrackSlot, preset: Sf2PresetOption | null) => {
      if (preset) {
        engineRef.current?.setSlotPreset(track, preset.bank, preset.program, preset.name);
      } else {
        engineRef.current?.clearSlotPreset(track);
      }
      const nextSelection: Sf2PresetSelection | null = preset
        ? {
            bank: preset.bank,
            program: preset.program,
            name: preset.name,
          }
        : null;
      setMasterTrackPresets((prev) => {
        const next = { ...prev };
        if (nextSelection) {
          next[track] = nextSelection;
        } else {
          delete next[track];
        }
        return next;
      });
      setSf2MetaBySlot((prev) => {
        const master = prev.master;
        if (!master) return prev;
        const nextMap: Partial<Record<Sf2TrackSlot, Sf2PresetSelection | null>> = {
          ...(master.masterTrackPresets ?? {}),
        };
        if (nextSelection) {
          nextMap[track] = nextSelection;
        } else {
          delete nextMap[track];
        }
        return {
          ...prev,
          master: {
            ...master,
            masterTrackPresets: Object.keys(nextMap).length > 0 ? nextMap : undefined,
          },
        };
      });
      try {
        await updateMasterTrackPreset(track, nextSelection);
      } catch {
        // Non-fatal persistence fallback
      }
    },
    []
  );

  const handlePreviewSf2Slot = useCallback((slot: Sf2Slot) => {
    engineRef.current?.previewSlotSound(slot).catch(() => {});
  }, []);

  const handleClearSf2 = useCallback(async (slot: Sf2Slot) => {
    setSf2LoadingSlot(slot);
    try {
      await clearSf2(slot);
      await engineRef.current?.unloadSoundFont(slot);
      setSf2MetaBySlot((prev) => ({ ...prev, [slot]: null }));
      setSf2PresetsBySlot((prev) => ({ ...prev, [slot]: [] }));
      setSf2StatusBySlot((prev) => ({ ...prev, [slot]: undefined }));
      if (slot === 'master') {
        setMasterTrackPresets({});
      }
    } finally {
      setSf2LoadingSlot(null);
    }
  }, []);

  const handleLoadAudioLoopFile = useCallback(
    async (file: File) => {
      setAudioLoopLoading(true);
      try {
        const buffer = await file.arrayBuffer();
        let durationSec: number | undefined;
        let waveformPeaks: number[] | undefined;
        if (engineRef.current) {
          try {
            const decoded = await engineRef.current.loadAudioLoopBuffer(buffer);
            durationSec = decoded.durationSec;
            waveformPeaks = decoded.waveformPeaks;
            audioLoopHydratedRef.current = true;
          } catch {
            audioLoopHydratedRef.current = false;
          }
        }
        const meta = await saveAudioLoop({
          name: file.name,
          data: buffer,
          mimeType: file.type || 'audio/wav',
          sourceBpm: audioLoopMixer.sourceBpm || bpm,
          durationSec,
          waveformPeaks,
        });
        setAudioLoopMeta(meta);
        flashStemStatus(`Loaded "${file.name}"`);
      } catch {
        flashStemStatus('Failed to load audio loop');
      } finally {
        setAudioLoopLoading(false);
      }
    },
    [audioLoopMixer.sourceBpm, bpm, flashStemStatus]
  );

  const handleClearAudioLoop = useCallback(async () => {
    setAudioLoopLoading(true);
    try {
      await clearAudioLoop();
      engineRef.current?.clearAudioLoop();
      audioLoopHydratedRef.current = false;
      setAudioLoopMeta(null);
      flashStemStatus('Cleared audio loop');
    } finally {
      setAudioLoopLoading(false);
    }
  }, [flashStemStatus]);

  const handleChangeAudioLoopMixer = useCallback(
    (patch: Partial<AudioLoopMixerState>) => {
      setAudioLoopMixer((prev) => {
        const next = { ...prev, ...patch };
        if (patch.sourceBpm !== undefined && audioLoopMeta) {
          updateAudioLoopSourceBpm(next.sourceBpm).catch(() => {});
        }
        return next;
      });
    },
    [audioLoopMeta]
  );

  const handleExportMidi = useCallback(() => {
    if (playbackMode === 'song') {
      downloadSongMidiFile(sections, songBaseConfig);
    } else {
      downloadMidiFile(sequenceConfig);
    }
  }, [playbackMode, sections, songBaseConfig, sequenceConfig]);

  const handleExportTrackMidi = useCallback(
    (track: TrackId) => {
      if (playbackMode === 'song') {
        downloadTrackSongMidiFile(sections, songBaseConfig, track);
      } else {
        downloadTrackMidiFile(sequenceConfig, track);
      }
    },
    [playbackMode, sections, songBaseConfig, sequenceConfig]
  );

  const handleBuildArrangedSong = useCallback(
    (options: {
      templateId: ArrangementTemplateId;
      feelId: string;
      baseChords: string[];
      chorusChords?: string[];
    }) => {
      const feel = THAI_INDIE_FEELS.find((f) => f.id === options.feelId);
      pushHistory();
      if (feel) {
        setActiveFeelId(feel.id);
        setTimeSig(feel.defaultSig);
        setBpm(feel.bpm);
        setSwing(feel.swing);
        setDensity(feel.density);
        setGrooveFeel(feel.recommendedGrooveFeel);
        setBassStyle(feel.recommendedBassStyle);
        setKeysStyle(feel.recommendedKeysStyle);
        if (feel.defaultPatches) {
          setBassPatch(feel.defaultPatches.bass);
          setKeysPatch(feel.defaultPatches.keys);
        }
      }
      const arranged = buildArrangedSongSections({
        templateId: options.templateId,
        feelId: options.feelId,
        key: musicalKey,
        baseChords: options.baseChords,
        chorusChords: options.chorusChords,
        timeSignature: feel?.defaultSig ?? timeSig,
      });
      setSections(arranged);
      setActiveSectionId(arranged[0]?.id ?? activeSectionId);
      setPlaybackMode('song');
      setCurrentBar(0);
      setSongBar(0);
      setCurrentStep(0);
    },
    [pushHistory, musicalKey, timeSig, activeSectionId]
  );

  const handleExportWav = useCallback(
    async (targetTrack: TrackId | 'all') => {
      setWavRenderingTarget(targetTrack);
      try {
        const targetSeq =
          playbackMode === 'song'
            ? songSequence
            : buildPatternSequence(sequenceConfig);
        const targetBars =
          playbackMode === 'song' ? totalSongBars : (activeSection?.bars ?? bars);
        const bytes = await renderSequenceToWavBytes({
          sequence: targetSeq,
          bpm,
          timeSignature: timeSig,
          targetTrack,
          includeCountIn: exportWavCountIn,
        });
        const filename = buildWavFilename({
          targetTrack,
          timeSignature: timeSig,
          key: musicalKey,
          bpm,
          totalBars: targetBars,
        });
        downloadWavFile(bytes, filename);
      } finally {
        setWavRenderingTarget(null);
      }
    },
    [
      playbackMode,
      songSequence,
      sequenceConfig,
      totalSongBars,
      activeSection?.bars,
      bars,
      bpm,
      timeSig,
      musicalKey,
      exportWavCountIn,
    ]
  );

  const handleToggleAutoFill = useCallback(() => {
    updateActiveSection((sec) => ({ ...sec, autoFill: !sec.autoFill }));
  }, [updateActiveSection]);

  const totalSf2Bytes = getTotalSf2Bytes(sf2MetaBySlot);
  const sf2TotalMb = (totalSf2Bytes / (1024 * 1024)).toFixed(totalSf2Bytes > 0 ? 1 : 0);
  const sf2RamWarning = totalSf2Bytes > SF2_RAM_WARNING_BYTES;

  return (
    <div
      onPointerDown={() => engineRef.current?.warmUpAudio()}
      className="min-h-screen overflow-x-hidden bg-[#0E0F12] text-[#F8FAFC]"
    >
      {/* Zone 1 — Single-Row Top Bar */}
      <TransportBar
        isPlaying={isPlaying}
        isCountingIn={isCountingIn}
        countInBeat={countInBeat}
        countInEnabled={countInEnabled}
        onToggleCountIn={() => setCountInEnabled((prev) => !prev)}
        metronomeEnabled={metronomeEnabled}
        onToggleMetronome={() => setMetronomeEnabled((prev) => !prev)}
        onTapTempo={handleTapTempo}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onTogglePlay={handleTogglePlay}
        onRewind={handleRewind}
        timeSig={timeSig}
        onChangeTimeSig={handleChangeTimeSig}
        bpm={bpm}
        onChangeBpm={setBpm}
        halfTime={halfTime}
        onToggleHalfTime={() => setHalfTime((prev) => !prev)}
        musicalKey={musicalKey}
        onChangeKey={setMusicalKey}
        bars={bars}
        onChangeBars={handleChangeBars}
        engineMode={engineMode}
        sf2TotalMb={sf2TotalMb}
        sf2RamWarning={sf2RamWarning}
        stemCount={stems.length}
        projectCount={projects.length}
        onExportMidi={() => setExportModalOpen(true)}
        onOpenProjects={() => setUtilityModal('projects')}
        onOpenStems={() => setUtilityModal('stems')}
        onOpenFx={() => setUtilityModal('fx')}
        currentBar={currentBar}
        currentStep={currentStep}
      />

      {/* Zone 2 & Zone 3 */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-3 py-3 pb-8 sm:px-4">
        {/* Compact Song Section Tabs */}
        <SectionBar
          sections={sections}
          activeSectionId={activeSectionId}
          playbackMode={playbackMode}
          isPlaying={isPlaying}
          onSelectSection={(id) => {
            setActiveSectionId(id);
            setCurrentBar(0);
          }}
          onTogglePlaybackMode={() =>
            setPlaybackMode((prev) => (prev === 'loop' ? 'song' : 'loop'))
          }
          onOpenSongBuilder={() => setSongBuilderOpen(true)}
          onAddSection={handleAddSection}
          onDuplicateSection={handleDuplicateSection}
          onReorderSection={handleReorderSection}
          onDeleteSection={handleDeleteSection}
          onToggleSectionBars={handleToggleSectionBars}
        />

        {/* Inline Tappable Chord Strip (directly accessible without digging into a tab) */}
        <ChordEditor
          chords={activeChords}
          bars={(activeSection?.bars ?? 4) as 4 | 8}
          musicalKey={musicalKey}
          currentBar={currentBar}
          selectedBarIndex={selectedChordBar}
          onSelectBarIndex={setSelectedChordBar}
          onUpdateChord={handleUpdateChord}
          onApplyChordList={handleApplyChordList}
        />

        {/* 4-Track Timeline */}
        <TrackTimeline
          timeSig={timeSig}
          bars={displayedBars}
          chords={activeChords}
          sequence={timelineSequence}
          mixer={mixer}
          bassPatch={bassPatch}
          keysPatch={keysPatch}
          selectedTrack={selectedTrack}
          currentBar={currentBar}
          currentStep={currentStep}
          isPlaying={isPlaying}
          autoFill={autoFill}
          humanize={humanize}
          engineMode={engineMode}
          audioLoopMeta={audioLoopMeta}
          audioLoopMixer={audioLoopMixer}
          audioLoopLoading={audioLoopLoading}
          playbackMode={playbackMode}
          sections={sections}
          activeSectionId={activeSectionId}
          songBar={songBar}
          onSelectSection={(id) => {
            setActiveSectionId(id);
            if (!isPlaying) {
              setCurrentBar(0);
            }
          }}
          onSelectTrack={handleSelectTrack}
          onEditChordBar={handleEditChordBar}
          onChangeTrackMixer={handleChangeTrackMixer}
          onChangeBassPatch={setBassPatch}
          onChangeKeysPatch={setKeysPatch}
          onSaveStem={(track) => handleSaveStem(track)}
          onExportTrackMidi={handleExportTrackMidi}
          onLoadAudioLoopFile={handleLoadAudioLoopFile}
          onClearAudioLoop={handleClearAudioLoop}
          onChangeAudioLoopMixer={handleChangeAudioLoopMixer}
        />

        {/* Zone 3 — Context-Aware Bottom Instrument Board */}
        <FocusDrawer
          selectedTrack={selectedTrack}
          collapsed={drawerCollapsed}
          onToggleCollapsed={() => setDrawerCollapsed((prev) => !prev)}
          drumsPanel={
            <DrumMatrix
              timeSig={timeSig}
              pattern={activeDrums}
              currentStep={currentStep}
              isPlaying={isPlaying}
              autoFill={autoFill}
              activeFeelId={activeFeelId}
              mutedDrumLanes={mutedDrumLanes}
              density={density}
              humanize={humanize}
              onSelectFeel={handleSelectThaiFeel}
              onToggleLaneMute={handleToggleDrumLaneMute}
              onChangeDensity={handleChangeDensity}
              onChangeHumanize={setHumanize}
              onToggleAutoFill={handleToggleAutoFill}
              onTogglePad={handleTogglePad}
              onSaveStem={() => handleSaveStem('drums')}
            />
          }
          bassPanel={
            <BassBoard
              bassStyle={bassStyle}
              bassPatch={bassPatch}
              density={density}
              humanize={humanize}
              lockToKick={bassLockToKick}
              stepsPerBar={expectedLen}
              activeStepMask={effectiveBassMask}
              hasCustomMask={Boolean(bassRhythmMask && bassRhythmMask.length === expectedLen)}
              currentStep={currentStep}
              isPlaying={isPlaying}
              onSelectBassStyle={(style) => {
                setBassStyle(style);
                setBassOverride68(null);
                setBassOverride44(null);
                setBassRhythmMask(null);
              }}
              onChangeBassPatch={setBassPatch}
              onChangeDensity={handleChangeDensity}
              onChangeHumanize={setHumanize}
              onToggleLockToKick={() => {
                pushHistory();
                setBassLockToKick((prev) => !prev);
                setBassRhythmMask(null);
              }}
              onToggleRhythmStep={(stepIdx) => {
                pushHistory();
                setBassRhythmMask(() => {
                  const next = [...effectiveBassMask];
                  next[stepIdx] = (next[stepIdx] ?? 0) > 0 ? 0 : 1;
                  return next;
                });
              }}
              onResetRhythmMask={() => {
                pushHistory();
                setBassRhythmMask(null);
              }}
              onPreviewBass={() => {
                engineRef.current?.triggerLiveNote('bass', 36, 104, 420).catch(() => {});
              }}
              onSaveStem={() => handleSaveStem('bass')}
            />
          }
          keysPanel={
            <KeysBoard
              musicalKey={musicalKey}
              chords={activeChords}
              keysStyle={keysStyle}
              keysPatch={keysPatch}
              keysTension={keysTension}
              keysAutoFill={keysAutoFill}
              stepsPerBar={expectedLen}
              activeStepMask={effectiveKeysMask}
              hasCustomMask={Boolean(keysRhythmMask && keysRhythmMask.length === expectedLen)}
              currentStep={currentStep}
              isPlaying={isPlaying}
              onSelectKeysStyle={(style) => {
                setKeysStyle(style);
                setSynthOverride68(null);
                setSynthOverride44(null);
                setKeysRhythmMask(null);
              }}
              onChangeKeysPatch={setKeysPatch}
              onChangeKeysTension={(level) => {
                pushHistory();
                setKeysTension(level);
              }}
              onToggleKeysAutoFill={() => {
                pushHistory();
                setKeysAutoFill((prev) => !prev);
              }}
              onToggleRhythmStep={(stepIdx) => {
                pushHistory();
                setKeysRhythmMask(() => {
                  const next = [...effectiveKeysMask];
                  next[stepIdx] = (next[stepIdx] ?? 0) > 0 ? 0 : 1;
                  return next;
                });
              }}
              onResetRhythmMask={() => {
                pushHistory();
                setKeysRhythmMask(null);
              }}
              onTriggerNote={(midi, vel, dur) => {
                engineRef.current?.triggerLiveNote('keys', midi, vel, dur).catch(() => {});
              }}
              onTriggerChord={(notes, vel, dur) => {
                engineRef.current?.triggerLiveChord(notes, vel, dur).catch(() => {});
              }}
              onSaveStem={() => handleSaveStem('keys')}
            />
          }
          audioLoopPanel={
            <div data-testid="audio-loop-board" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#F8FAFC]">
                  {audioLoopMeta ? audioLoopMeta.name : 'No audio loop loaded'}
                </div>
                <div className="font-lcd text-[10px] text-[#8C93A3]">
                  {audioLoopMeta
                    ? `${audioLoopMixer.sourceBpm} BPM · ${audioLoopMixer.syncBpm ? 'BPM Sync ON' : 'Original Speed'}`
                    : 'Use "Load .wav" on the Audio Loop track above (WAV / MP3 / M4A)'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleChangeAudioLoopMixer({ syncBpm: !audioLoopMixer.syncBpm })}
                  className={`font-lcd min-h-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                    audioLoopMixer.syncBpm
                      ? 'border-[#1EA896] bg-[#1EA896]/20 text-[#4ED6C4]'
                      : 'border-white/[0.1] bg-[#191B21] text-[#9BA1AE]'
                  }`}
                >
                  Sync BPM: {audioLoopMixer.syncBpm ? 'ON' : 'OFF'}
                </button>
                <label className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#191B21] px-3 py-1.5">
                  <span className="font-lcd text-[10px] text-[#9BA1AE]">SRC BPM</span>
                  <input
                    type="number"
                    min={40}
                    max={200}
                    value={audioLoopMixer.sourceBpm}
                    onChange={(e) =>
                      handleChangeAudioLoopMixer({
                        sourceBpm: Math.max(40, Math.min(200, Number(e.target.value) || 120)),
                      })
                    }
                    className="font-lcd w-14 bg-transparent text-xs font-bold text-[#F8FAFC] focus:outline-none"
                  />
                </label>
                {audioLoopMeta && (
                  <button
                    type="button"
                    onClick={handleClearAudioLoop}
                    className="min-h-[44px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                  >
                    Clear Loop
                  </button>
                )}
              </div>
            </div>
          }
        />
      </main>

      {/* Switchable Utility Overlay Modal (Projects / Stems / SF2 & FX) */}
      {utilityModal && (
        <div
          data-testid={`utility-modal-${utilityModal}`}
          role="dialog"
          aria-modal="true"
          aria-label={
            utilityModal === 'projects'
              ? 'Projects manager'
              : utilityModal === 'stems'
                ? 'Stem library'
                : 'SF2 SoundFonts and FX rack'
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) setUtilityModal(null);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 pt-16 backdrop-blur-sm sm:p-6 sm:pt-20"
        >
          <div className="studio-glass w-full max-w-[960px] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#14161B] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#181A20] px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                {(['projects', 'stems', 'fx'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    data-testid={`modal-tab-${tab}`}
                    onClick={() => setUtilityModal(tab)}
                    className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition ${
                      utilityModal === tab
                        ? 'bg-[#22C55E] text-[#052E16]'
                        : 'text-[#9BA1AE] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {tab === 'projects'
                      ? `Projects (${projects.length})`
                      : tab === 'stems'
                        ? `Stems (${stems.length})`
                        : `SF2 / FX (${sf2TotalMb} MB)`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="utility-modal-close"
                aria-label="Close overlay"
                onClick={() => setUtilityModal(null)}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-[#0E0F12] text-[#D4D8E1] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-4">
              {utilityModal === 'projects' && (
                <ProjectDrawerPanel
                  projects={projects}
                  projectStatus={projectStatus}
                  onSaveProject={handleSaveProject}
                  onLoadProject={(proj) => {
                    handleLoadProject(proj);
                    setUtilityModal(null);
                  }}
                  onDeleteProject={handleDeleteProject}
                  onExportProjectJson={handleExportProjectJson}
                  onImportProjectJson={handleImportProjectJson}
                />
              )}
              {utilityModal === 'stems' && (
                <StemLibraryPanel
                  stems={stems}
                  stemStatus={stemStatus}
                  onSaveStem={handleSaveStem}
                  onLoadStem={(stem) => {
                    handleLoadStem(stem);
                    setUtilityModal(null);
                  }}
                  onDeleteStem={handleDeleteStem}
                />
              )}
              {utilityModal === 'fx' && (
                <MixerFxRack
                  grooveFeel={grooveFeel}
                  onChangeGrooveFeel={handleChangeGrooveFeel}
                  autoFill={autoFill}
                  onToggleAutoFill={handleToggleAutoFill}
                  swing={swing}
                  onChangeSwing={setSwing}
                  humanize={humanize}
                  onChangeHumanize={setHumanize}
                  reverb={reverb}
                  onChangeReverb={setReverb}
                  chorus={chorus}
                  onChangeChorus={setChorus}
                  tone={tone}
                  onChangeTone={setTone}
                  engineMode={engineMode}
                  sf2MetaBySlot={sf2MetaBySlot}
                  sf2LoadingSlot={sf2LoadingSlot}
                  sf2StatusBySlot={sf2StatusBySlot}
                  sf2PresetsBySlot={sf2PresetsBySlot}
                  masterTrackPresets={masterTrackPresets}
                  sf2UploadError={sf2UploadError}
                  onSf2UploadError={setSf2UploadError}
                  onSelectSf2Preset={handleSelectSf2Preset}
                  onSelectMasterTrackPreset={handleSelectMasterTrackPreset}
                  onPreviewSf2Slot={handlePreviewSf2Slot}
                  onLoadSf2File={handleLoadSf2File}
                  onClearSf2={handleClearSf2}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <SongBuilderModal
        isOpen={songBuilderOpen}
        musicalKey={musicalKey}
        initialChords={activeChords}
        initialFeelId={activeFeelId}
        onClose={() => setSongBuilderOpen(false)}
        onBuildSong={handleBuildArrangedSong}
      />

      <ExportModal
        isOpen={exportModalOpen}
        timeSig={timeSig}
        musicalKey={musicalKey}
        bpm={bpm}
        totalBars={displayedBars}
        includeCountIn={exportWavCountIn}
        renderingTarget={wavRenderingTarget}
        onToggleCountIn={() => setExportWavCountIn((prev) => !prev)}
        onExportFullMidi={handleExportMidi}
        onExportTrackMidi={handleExportTrackMidi}
        onExportWav={handleExportWav}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}

export default App;
