import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BassPatchId,
  BassStep,
  blendStyleDna,
  BUILT_IN_PRESETS,
  cloneDrumPattern,
  DrumLane,
  DrumPattern,
  exportStyleDnaJson,
  getStepsPerBar,
  importStyleDnaJson,
  KeysPatchId,
  MusicalKey,
  StyleDnaPack,
  SynthStep,
  TimeSignature,
} from './data/styleDna';
import {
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
  Sf2Slot,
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
import { TransportBar } from './components/TransportBar';
import { SectionBar } from './components/SectionBar';
import { TrackTimeline } from './components/TrackTimeline';
import { FocusDrawer, FocusDrawerTab } from './components/FocusDrawer';
import { StyleDnaDeck } from './components/StyleDnaDeck';
import { DrumMatrix } from './components/DrumMatrix';
import { MixerFxRack } from './components/MixerFxRack';
import { StemLibraryPanel } from './components/StemLibraryPanel';
import { ProjectDrawerPanel } from './components/ProjectDrawerPanel';

const DEFAULT_PRESET = BUILT_IN_PRESETS[0]; // Mars Loner (6/8, 120 BPM, C Major)
const MAX_HISTORY = 30;

interface HistorySnapshot {
  sections: SongSection[];
  activeSectionId: string;
  grooveFeel: GrooveFeelId;
  humanize: number;
  swing: number;
}

export function App() {
  const [presets, setPresets] = useState<StyleDnaPack[]>(BUILT_IN_PRESETS);
  const [activePresetId, setActivePresetId] = useState<string>(DEFAULT_PRESET.id);
  const [blendPresetId, setBlendPresetId] = useState<string>(BUILT_IN_PRESETS[1].id);
  const [blendPct, setBlendPct] = useState<number>(0);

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

  // Track view & Bottom Focus Drawer state
  const [selectedTrack, setSelectedTrack] = useState<TrackId>('drums');
  const [activeDrawerTab, setActiveDrawerTab] = useState<FocusDrawerTab>('drums');
  const [drawerCollapsed, setDrawerCollapsed] = useState<boolean>(false);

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
  const [dnaStatus, setDnaStatus] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);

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
    };
    setUndoStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
    setRedoStack([]);
  }, [sections, activeSectionId, grooveFeel, humanize, swing]);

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
        },
      ]);
      setSections(cloneSongSections(last.sections));
      setActiveSectionId(last.activeSectionId);
      setGrooveFeel(last.grooveFeel);
      setHumanize(last.humanize);
      setSwing(last.swing);
      return prev.slice(0, -1);
    });
  }, [sections, activeSectionId, grooveFeel, humanize, swing]);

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
        },
      ]);
      setSections(cloneSongSections(next.sections));
      setActiveSectionId(next.activeSectionId);
      setGrooveFeel(next.grooveFeel);
      setHumanize(next.humanize);
      setSwing(next.swing);
      return prev.slice(0, -1);
    });
  }, [sections, activeSectionId, grooveFeel, humanize, swing]);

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

  const handleSelectTrack = useCallback((track: TrackId) => {
    setSelectedTrack(track);
    setDrawerCollapsed(false);
    setActiveDrawerTab(track === 'drums' ? 'drums' : 'dna');
  }, []);

  const handleEditChordBar = useCallback((barIndex: number) => {
    setSelectedTrack('keys');
    setSelectedChordBar(barIndex);
    setDrawerCollapsed(false);
    setActiveDrawerTab('dna');
  }, []);

  const handleOpenDrawerTab = useCallback((tab: FocusDrawerTab) => {
    setDrawerCollapsed(false);
    setActiveDrawerTab(tab);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const next = presets.find((p) => p.id === id);
      if (!next) return;
      pushHistory();
      setActivePresetId(next.id);
      setBlendPct(0);
      setTimeSig(next.defaultSig);
      setBpm(next.bpm);
      setMusicalKey(next.key);
      setSwing(next.swing);
      setDensity(next.density);
      const starter = createStarterSections(next, next.defaultSig);
      setSections(starter);
      setActiveSectionId(starter[1]?.id ?? starter[0].id);
      setBassOverride68(null);
      setBassOverride44(null);
      setSynthOverride68(null);
      setSynthOverride44(null);
      if (next.defaultPatches) {
        setBassPatch(next.defaultPatches.bass);
        setKeysPatch(next.defaultPatches.keys);
      }
      setCurrentBar(0);
      setCurrentStep(0);
    },
    [presets, pushHistory]
  );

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

  const handleChangeBlendPct = useCallback(
    (val: number) => {
      setBlendPct(val);
      const nextBlended = blendStyleDna(activePreset, blendPreset, val, timeSig, density);
      setSections((prev) =>
        prev.map((s) =>
          s.id === activeSectionId
            ? {
                ...s,
                drumPattern: cloneDrumPattern(nextBlended.drums),
                chords: resizeSectionChords(nextBlended.chords, s.bars),
              }
            : s
        )
      );
      setBassOverride68(null);
      setBassOverride44(null);
      setSynthOverride68(null);
      setSynthOverride44(null);
    },
    [activePreset, blendPreset, timeSig, density, activeSectionId]
  );

  const handleSelectBlendPreset = useCallback(
    (id: string) => {
      setBlendPresetId(id);
      const target = presets.find((p) => p.id === id) ?? presets[0];
      const nextBlended = blendStyleDna(activePreset, target, blendPct, timeSig, density);
      setSections((prev) =>
        prev.map((s) =>
          s.id === activeSectionId
            ? {
                ...s,
                drumPattern: cloneDrumPattern(nextBlended.drums),
              }
            : s
        )
      );
      setBassOverride68(null);
      setBassOverride44(null);
      setSynthOverride68(null);
      setSynthOverride44(null);
    },
    [presets, activePreset, blendPct, timeSig, density, activeSectionId]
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
        setDrawerCollapsed(false);
        setActiveDrawerTab('stems');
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

  const handleImportDna = useCallback(
    async (file: File) => {
      try {
        const raw = await file.text();
        const result = importStyleDnaJson(raw);
        if (!result.ok) {
          setDnaStatus({
            type: 'error',
            message: `Invalid DNA: ${result.errors[0]}`,
          });
          return;
        }
        const imported = result.pack;
        pushHistory();
        setPresets((prev) => {
          const exists = prev.some((p) => p.id === imported.id);
          return exists
            ? prev.map((p) => (p.id === imported.id ? imported : p))
            : [...prev, imported];
        });
        setActivePresetId(imported.id);
        setBlendPct(0);
        setTimeSig(imported.defaultSig);
        setBpm(imported.bpm);
        setMusicalKey(imported.key);
        setSwing(imported.swing);
        setDensity(imported.density);
        const starter = createStarterSections(imported, imported.defaultSig);
        setSections(starter);
        setActiveSectionId(starter[1]?.id ?? starter[0].id);
        setBassOverride68(null);
        setBassOverride44(null);
        setSynthOverride68(null);
        setSynthOverride44(null);
        if (imported.defaultPatches) {
          setBassPatch(imported.defaultPatches.bass);
          setKeysPatch(imported.defaultPatches.keys);
        }
        setDnaStatus({ type: 'ok', message: `Loaded ${imported.name}` });
      } catch {
        setDnaStatus({ type: 'error', message: 'Failed to read JSON file' });
      }
    },
    [pushHistory]
  );

  const handleExportDna = useCallback(() => {
    const packToExport: StyleDnaPack = {
      ...activePreset,
      defaultSig: timeSig,
      bpm,
      key: musicalKey,
      swing,
      density,
      chords: activeChords,
      drums68: timeSig === '6/8' ? activeDrums : activePreset.drums68,
      drums44: timeSig === '4/4' ? activeDrums : activePreset.drums44,
      bass68: bassOverride68 ?? activePreset.bass68,
      bass44: bassOverride44 ?? activePreset.bass44,
      synth68: synthOverride68 ?? activePreset.synth68,
      synth44: synthOverride44 ?? activePreset.synth44,
      defaultPatches: { bass: bassPatch, keys: keysPatch },
    };
    const json = exportStyleDnaJson(packToExport);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${packToExport.id}-dna.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDnaStatus({ type: 'ok', message: `Exported ${packToExport.id}-dna.json` });
  }, [
    activePreset,
    timeSig,
    bpm,
    musicalKey,
    swing,
    density,
    activeChords,
    activeDrums,
    bassOverride68,
    bassOverride44,
    synthOverride68,
    synthOverride44,
    bassPatch,
    keysPatch,
  ]);

  const handleToggleAutoFill = useCallback(() => {
    updateActiveSection((sec) => ({ ...sec, autoFill: !sec.autoFill }));
  }, [updateActiveSection]);

  const totalSf2Bytes = getTotalSf2Bytes(sf2MetaBySlot);
  const sf2TotalMb = (totalSf2Bytes / (1024 * 1024)).toFixed(totalSf2Bytes > 0 ? 1 : 0);
  const sf2RamWarning = totalSf2Bytes > SF2_RAM_WARNING_BYTES;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0E0F12] text-[#F8FAFC]">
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
        onExportMidi={handleExportMidi}
        onOpenDna={() => handleOpenDrawerTab('dna')}
        onOpenFx={() => handleOpenDrawerTab('fx')}
        currentBar={currentBar}
        currentStep={currentStep}
      />

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-3 py-3 pb-8 sm:px-4">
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
          onAddSection={handleAddSection}
          onDuplicateSection={handleDuplicateSection}
          onReorderSection={handleReorderSection}
          onDeleteSection={handleDeleteSection}
          onToggleSectionBars={handleToggleSectionBars}
        />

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

        <FocusDrawer
          activeTab={activeDrawerTab}
          collapsed={drawerCollapsed}
          stemCount={stems.length}
          projectCount={projects.length}
          onChangeTab={handleOpenDrawerTab}
          onToggleCollapsed={() => setDrawerCollapsed((prev) => !prev)}
          drumsPanel={
            <DrumMatrix
              timeSig={timeSig}
              pattern={activeDrums}
              currentStep={currentStep}
              isPlaying={isPlaying}
              autoFill={autoFill}
              onToggleAutoFill={handleToggleAutoFill}
              onTogglePad={handleTogglePad}
              onSaveStem={() => handleSaveStem('drums')}
            />
          }
          dnaPanel={
            <StyleDnaDeck
              presets={presets}
              activePresetId={activePresetId}
              blendPresetId={blendPresetId}
              blendPct={blendPct}
              swing={swing}
              density={density}
              chords={activeChords}
              sectionBars={activeSection?.bars ?? 4}
              currentBar={currentBar}
              selectedChordBar={selectedChordBar}
              bassPatch={bassPatch}
              keysPatch={keysPatch}
              onChangeBassPatch={setBassPatch}
              onChangeKeysPatch={setKeysPatch}
              onSaveStem={(track) => handleSaveStem(track)}
              onSelectChordBar={setSelectedChordBar}
              onUpdateChord={handleUpdateChord}
              onApplyChordList={handleApplyChordList}
              onSelectPreset={handleSelectPreset}
              onSelectBlendPreset={handleSelectBlendPreset}
              onChangeBlendPct={handleChangeBlendPct}
              onChangeSwing={setSwing}
              onChangeDensity={handleChangeDensity}
              onImportDna={handleImportDna}
              onExportDna={handleExportDna}
              dnaStatus={dnaStatus}
            />
          }
          stemsPanel={
            <StemLibraryPanel
              stems={stems}
              stemStatus={stemStatus}
              onSaveStem={handleSaveStem}
              onLoadStem={handleLoadStem}
              onDeleteStem={handleDeleteStem}
            />
          }
          projectsPanel={
            <ProjectDrawerPanel
              projects={projects}
              projectStatus={projectStatus}
              onSaveProject={handleSaveProject}
              onLoadProject={handleLoadProject}
              onDeleteProject={handleDeleteProject}
              onExportProjectJson={handleExportProjectJson}
              onImportProjectJson={handleImportProjectJson}
            />
          }
          fxPanel={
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
              sf2UploadError={sf2UploadError}
              onSf2UploadError={setSf2UploadError}
              onSelectSf2Preset={handleSelectSf2Preset}
              onPreviewSf2Slot={handlePreviewSf2Slot}
              onLoadSf2File={handleLoadSf2File}
              onClearSf2={handleClearSf2}
            />
          }
        />
      </main>
    </div>
  );
}

export default App;
