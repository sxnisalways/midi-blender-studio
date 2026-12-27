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
import type { GrooveFeelId } from './audio/humanizer';
import { downloadMidiFile, downloadTrackMidiFile } from './midi/exporter';
import {
  buildPatternSequence,
  SequenceConfig,
  TrackId,
  TrackMixerState,
} from './midi/patternEngine';
import { EngineMode, SoundEngine } from './audio/soundEngine';
import {
  clearSf2,
  loadSf2,
  saveSf2,
  Sf2Metadata,
} from './storage/sf2Store';
import {
  deleteStem,
  listStems,
  saveStem,
  StemRecord,
} from './storage/stemStore';
import { TransportBar } from './components/TransportBar';
import { TrackTimeline } from './components/TrackTimeline';
import { FocusDrawer, FocusDrawerTab } from './components/FocusDrawer';
import { StyleDnaDeck } from './components/StyleDnaDeck';
import { DrumMatrix } from './components/DrumMatrix';
import { MixerFxRack } from './components/MixerFxRack';
import { StemLibraryPanel } from './components/StemLibraryPanel';

const DEFAULT_PRESET = BUILT_IN_PRESETS[0]; // Mars Loner (6/8, 120 BPM, C Major)

function cloneOverrides(pack: StyleDnaPack, sig: TimeSignature): DrumPattern {
  return cloneDrumPattern(sig === '6/8' ? pack.drums68 : pack.drums44);
}

export function App() {
  const [presets, setPresets] = useState<StyleDnaPack[]>(BUILT_IN_PRESETS);
  const [activePresetId, setActivePresetId] = useState<string>(DEFAULT_PRESET.id);
  const [blendPresetId, setBlendPresetId] = useState<string>(BUILT_IN_PRESETS[1].id);
  const [blendPct, setBlendPct] = useState<number>(0);

  const [timeSig, setTimeSig] = useState<TimeSignature>(DEFAULT_PRESET.defaultSig);
  const [bpm, setBpm] = useState<number>(DEFAULT_PRESET.bpm);
  const [musicalKey, setMusicalKey] = useState<MusicalKey>(DEFAULT_PRESET.key);
  const [bars, setBars] = useState<4 | 8 | 16>(4);
  const [swing, setSwing] = useState<number>(DEFAULT_PRESET.swing);
  const [density, setDensity] = useState<number>(DEFAULT_PRESET.density);

  const [bassPatch, setBassPatch] = useState<BassPatchId>(
    DEFAULT_PRESET.defaultPatches?.bass ?? 'finger-bass'
  );
  const [keysPatch, setKeysPatch] = useState<KeysPatchId>(
    DEFAULT_PRESET.defaultPatches?.keys ?? 'clean-guitar'
  );

  // Per-track overrides (supports editing & mixing saved stems independently)
  const [drumOverride68, setDrumOverride68] = useState<DrumPattern | null>(() =>
    cloneOverrides(DEFAULT_PRESET, '6/8')
  );
  const [drumOverride44, setDrumOverride44] = useState<DrumPattern | null>(() =>
    cloneOverrides(DEFAULT_PRESET, '4/4')
  );
  const [bassOverride68, setBassOverride68] = useState<BassStep[] | null>(null);
  const [bassOverride44, setBassOverride44] = useState<BassStep[] | null>(null);
  const [synthOverride68, setSynthOverride68] = useState<SynthStep[] | null>(null);
  const [synthOverride44, setSynthOverride44] = useState<SynthStep[] | null>(null);
  const [chordsOverride, setChordsOverride] = useState<string[] | null>(null);

  // Mixer state
  const [mixer, setMixer] = useState<Record<TrackId, TrackMixerState>>({
    drums: { volume: 88, muted: false, solo: false },
    bass: { volume: 82, muted: false, solo: false },
    keys: { volume: 78, muted: false, solo: false },
  });

  // Humanizer v2 & FX Rack
  const [grooveFeel, setGrooveFeel] = useState<GrooveFeelId>('laid-back-68');
  const [autoFill, setAutoFill] = useState<boolean>(true);
  const [humanize, setHumanize] = useState<number>(35);
  const [reverb, setReverb] = useState<number>(28);
  const [chorus, setChorus] = useState<number>(22);
  const [tone, setTone] = useState<number>(76);

  // Track view & Bottom Focus Drawer state
  const [selectedTrack, setSelectedTrack] = useState<TrackId>('drums');
  const [activeDrawerTab, setActiveDrawerTab] = useState<FocusDrawerTab>('drums');
  const [drawerCollapsed, setDrawerCollapsed] = useState<boolean>(false);

  // Transport & playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentBar, setCurrentBar] = useState<number>(0);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [engineMode, setEngineMode] = useState<EngineMode>('SAMPLE');

  // SF2 persistence & Stem Library state
  const [sf2Meta, setSf2Meta] = useState<Sf2Metadata | null>(null);
  const [sf2Loading, setSf2Loading] = useState<boolean>(false);
  const [sf2Status, setSf2Status] = useState<string | null>(null);
  const [stems, setStems] = useState<StemRecord[]>([]);
  const [stemStatus, setStemStatus] = useState<string | null>(null);
  const [dnaStatus, setDnaStatus] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);

  const engineRef = useRef<SoundEngine | null>(null);
  const stemTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashStemStatus = useCallback((msg: string) => {
    setStemStatus(msg);
    if (stemTimerRef.current) clearTimeout(stemTimerRef.current);
    stemTimerRef.current = setTimeout(() => setStemStatus(null), 2600);
  }, []);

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

  const activeDrums = useMemo(() => {
    const override = timeSig === '6/8' ? drumOverride68 : drumOverride44;
    if (override && override.kick.length === expectedLen) {
      return override;
    }
    return blended.drums;
  }, [timeSig, drumOverride68, drumOverride44, expectedLen, blended.drums]);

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
    () => (chordsOverride && chordsOverride.length > 0 ? chordsOverride : blended.chords),
    [chordsOverride, blended.chords]
  );

  const sequenceConfig: SequenceConfig = useMemo(
    () => ({
      timeSig,
      bpm,
      key: musicalKey,
      bars,
      swing,
      humanize,
      chords: activeChords,
      drums: activeDrums,
      bass: activeBass,
      synth: activeSynth,
      bassPatch,
      keysPatch,
      seed: 4201,
      microTimingMs: activePreset.microTimingMs,
      velocityProfile: activePreset.velocityProfile,
      mixer,
      grooveFeel,
      autoFill,
      smoothVoiceLeading: true,
    }),
    [
      timeSig,
      bpm,
      musicalKey,
      bars,
      swing,
      humanize,
      activeChords,
      activeDrums,
      activeBass,
      activeSynth,
      bassPatch,
      keysPatch,
      activePreset.microTimingMs,
      activePreset.velocityProfile,
      mixer,
      grooveFeel,
      autoFill,
    ]
  );

  // Single source of truth preview sequence (unmuted visual preview for timeline regions)
  const timelineSequence = useMemo(
    () => buildPatternSequence({ ...sequenceConfig, mixer: undefined }),
    [sequenceConfig]
  );

  // Initialize SoundEngine & hydrate persisted SF2 + Stems from IndexedDB
  useEffect(() => {
    const engine = new SoundEngine();
    engineRef.current = engine;
    setEngineMode(engine.getMode());

    const offMode = engine.onModeChange((mode) => setEngineMode(mode));
    const offStep = engine.onStepChange((bar, step) => {
      setCurrentBar(bar);
      setCurrentStep(step);
    });

    let cancelled = false;
    loadSf2()
      .then((record) => {
        if (!cancelled && record) {
          setSf2Meta({
            name: record.name,
            size: record.size,
            updatedAt: record.updatedAt,
          });
          setSf2Status('Saved in IndexedDB');
        }
      })
      .catch(() => {
        // Ignore storage errors in restricted environments
      });

    listStems()
      .then((rows) => {
        if (!cancelled) setStems(rows);
      })
      .catch(() => {
        // Ignore storage errors
      });

    return () => {
      cancelled = true;
      if (stemTimerRef.current) clearTimeout(stemTimerRef.current);
      offMode();
      offStep();
      engine.stop();
    };
  }, []);

  // Push live updates into SoundEngine
  useEffect(() => {
    engineRef.current?.setSequenceConfig(sequenceConfig);
  }, [sequenceConfig]);

  useEffect(() => {
    engineRef.current?.setEffects({ reverb, chorus, tone });
  }, [reverb, chorus, tone]);

  useEffect(() => {
    engineRef.current?.setMixer(mixer);
  }, [mixer]);

  useEffect(() => {
    engineRef.current?.setPatches(bassPatch, keysPatch);
  }, [bassPatch, keysPatch]);

  const handleTogglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
      setCurrentStep(0);
      setCurrentBar(0);
      return;
    }
    try {
      await engine.ensureAudioReady();
      // Auto-hydrate persisted SF2 on first user gesture when AudioContext unlocks
      if (sf2Meta && engine.getMode() !== 'SF2') {
        const record = await loadSf2();
        if (record) {
          setSf2Loading(true);
          try {
            await engine.loadSoundFontBuffer(record.data, record.name);
            setSf2Status('SF2 Active');
          } catch {
            setSf2Status('Fallback Active');
          } finally {
            setSf2Loading(false);
          }
        }
      }
      engine.setSequenceConfig(sequenceConfig);
      await engine.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [isPlaying, sequenceConfig, sf2Meta]);

  const handleRewind = useCallback(() => {
    engineRef.current?.rewind();
    setCurrentBar(0);
    setCurrentStep(0);
  }, []);

  const handleSelectTrack = useCallback((track: TrackId) => {
    setSelectedTrack(track);
    setDrawerCollapsed(false);
    setActiveDrawerTab(track === 'drums' ? 'drums' : 'dna');
  }, []);

  const handleOpenDrawerTab = useCallback((tab: FocusDrawerTab) => {
    setDrawerCollapsed(false);
    setActiveDrawerTab(tab);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const next = presets.find((p) => p.id === id);
      if (!next) return;
      setActivePresetId(next.id);
      setBlendPct(0);
      setTimeSig(next.defaultSig);
      setBpm(next.bpm);
      setMusicalKey(next.key);
      setSwing(next.swing);
      setDensity(next.density);
      setDrumOverride68(cloneDrumPattern(next.drums68));
      setDrumOverride44(cloneDrumPattern(next.drums44));
      setBassOverride68(null);
      setBassOverride44(null);
      setSynthOverride68(null);
      setSynthOverride44(null);
      setChordsOverride(null);
      if (next.defaultPatches) {
        setBassPatch(next.defaultPatches.bass);
        setKeysPatch(next.defaultPatches.keys);
      }
      setCurrentBar(0);
      setCurrentStep(0);
    },
    [presets]
  );

  const handleChangeTimeSig = useCallback((sig: TimeSignature) => {
    setTimeSig(sig);
    setCurrentStep(0);
  }, []);

  const handleChangeBlendPct = useCallback((val: number) => {
    setBlendPct(val);
    setDrumOverride68(null);
    setDrumOverride44(null);
    setBassOverride68(null);
    setBassOverride44(null);
    setSynthOverride68(null);
    setSynthOverride44(null);
    setChordsOverride(null);
  }, []);

  const handleSelectBlendPreset = useCallback((id: string) => {
    setBlendPresetId(id);
    setDrumOverride68(null);
    setDrumOverride44(null);
    setBassOverride68(null);
    setBassOverride44(null);
    setSynthOverride68(null);
    setSynthOverride44(null);
    setChordsOverride(null);
  }, []);

  const handleChangeDensity = useCallback((val: number) => {
    setDensity(val);
    setDrumOverride68(null);
    setDrumOverride44(null);
    setBassOverride68(null);
    setBassOverride44(null);
    setSynthOverride68(null);
    setSynthOverride44(null);
  }, []);

  const handleTogglePad = useCallback(
    (lane: DrumLane, stepIndex: number) => {
      const current = cloneDrumPattern(activeDrums);
      const val = current[lane][stepIndex] ?? 0;
      const nextVal = val === 0 ? 84 : val < 95 ? 116 : 0;
      current[lane][stepIndex] = nextVal;
      if (timeSig === '6/8') {
        setDrumOverride68(current);
      } else {
        setDrumOverride44(current);
      }
      if (nextVal > 0) {
        engineRef.current?.previewDrumHit(lane, nextVal).catch(() => {});
      }
    },
    [activeDrums, timeSig]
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
      setTimeSig(stem.timeSig);
      setGrooveFeel(stem.payload.grooveFeel);
      setHumanize(stem.payload.humanize);
      setSwing(stem.payload.swing);

      if (stem.track === 'drums') {
        const cloned = cloneDrumPattern(stem.payload.pattern);
        if (stem.timeSig === '6/8') setDrumOverride68(cloned);
        else setDrumOverride44(cloned);
        setAutoFill(stem.payload.autoFill);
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
        setChordsOverride([...stem.payload.chords]);
        setKeysPatch(stem.payload.patch);
        setSelectedTrack('keys');
      }
      flashStemStatus(`Mixed "${stem.name}"`);
    },
    [flashStemStatus]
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

  const handleLoadSf2File = useCallback(async (file: File) => {
    setSf2Loading(true);
    setSf2Status('Loading…');
    try {
      const buffer = await file.arrayBuffer();
      const meta = await saveSf2(file.name, buffer);
      setSf2Meta(meta);
      if (engineRef.current) {
        await engineRef.current.ensureAudioReady();
        await engineRef.current.loadSoundFontBuffer(buffer, file.name);
      }
      setSf2Status('SF2 Active');
    } catch {
      setSf2Status('Saved · Fallback');
    } finally {
      setSf2Loading(false);
    }
  }, []);

  const handleClearSf2 = useCallback(async () => {
    setSf2Loading(true);
    try {
      await clearSf2();
      await engineRef.current?.unloadSoundFont();
      setSf2Meta(null);
      setSf2Status('Cleared');
    } finally {
      setSf2Loading(false);
    }
  }, []);

  const handleExportMidi = useCallback(() => {
    downloadMidiFile(sequenceConfig);
  }, [sequenceConfig]);

  const handleExportTrackMidi = useCallback(
    (track: TrackId) => {
      downloadTrackMidiFile(sequenceConfig, track);
    },
    [sequenceConfig]
  );

  const handleImportDna = useCallback(async (file: File) => {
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
      setDrumOverride68(cloneDrumPattern(imported.drums68));
      setDrumOverride44(cloneDrumPattern(imported.drums44));
      setBassOverride68(null);
      setBassOverride44(null);
      setSynthOverride68(null);
      setSynthOverride44(null);
      setChordsOverride(null);
      if (imported.defaultPatches) {
        setBassPatch(imported.defaultPatches.bass);
        setKeysPatch(imported.defaultPatches.keys);
      }
      setDnaStatus({ type: 'ok', message: `Loaded ${imported.name}` });
    } catch {
      setDnaStatus({ type: 'error', message: 'Failed to read JSON file' });
    }
  }, []);

  const handleExportDna = useCallback(() => {
    const packToExport: StyleDnaPack = {
      ...activePreset,
      defaultSig: timeSig,
      bpm,
      key: musicalKey,
      swing,
      density,
      chords: activeChords,
      drums68: drumOverride68 ?? activePreset.drums68,
      drums44: drumOverride44 ?? activePreset.drums44,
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
    drumOverride68,
    drumOverride44,
    bassOverride68,
    bassOverride44,
    synthOverride68,
    synthOverride44,
    bassPatch,
    keysPatch,
  ]);

  const handleToggleAutoFill = useCallback(() => {
    setAutoFill((prev) => !prev);
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#111214] text-[#F8FAFC]">
      <TransportBar
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onRewind={handleRewind}
        timeSig={timeSig}
        onChangeTimeSig={handleChangeTimeSig}
        bpm={bpm}
        onChangeBpm={setBpm}
        musicalKey={musicalKey}
        onChangeKey={setMusicalKey}
        bars={bars}
        onChangeBars={setBars}
        engineMode={engineMode}
        onExportMidi={handleExportMidi}
        onOpenDna={() => handleOpenDrawerTab('dna')}
        onOpenFx={() => handleOpenDrawerTab('fx')}
        currentBar={currentBar}
        currentStep={currentStep}
      />

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-3 py-3 pb-8 sm:px-4">
        <TrackTimeline
          timeSig={timeSig}
          bars={bars}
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
          onSelectTrack={handleSelectTrack}
          onChangeTrackMixer={handleChangeTrackMixer}
          onChangeBassPatch={setBassPatch}
          onChangeKeysPatch={setKeysPatch}
          onSaveStem={(track) => handleSaveStem(track)}
          onExportTrackMidi={handleExportTrackMidi}
        />

        <FocusDrawer
          activeTab={activeDrawerTab}
          collapsed={drawerCollapsed}
          stemCount={stems.length}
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
              currentBar={currentBar}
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
          fxPanel={
            <MixerFxRack
              grooveFeel={grooveFeel}
              onChangeGrooveFeel={setGrooveFeel}
              autoFill={autoFill}
              onToggleAutoFill={handleToggleAutoFill}
              humanize={humanize}
              onChangeHumanize={setHumanize}
              reverb={reverb}
              onChangeReverb={setReverb}
              chorus={chorus}
              onChangeChorus={setChorus}
              tone={tone}
              onChangeTone={setTone}
              engineMode={engineMode}
              sf2Meta={sf2Meta}
              sf2Loading={sf2Loading}
              sf2Status={sf2Status}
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
