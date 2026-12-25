import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BassPatchId,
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
  TimeSignature,
} from './data/styleDna';
import { downloadMidiFile } from './midi/exporter';
import { SequenceConfig, TrackId, TrackMixerState } from './midi/patternEngine';
import { EngineMode, SoundEngine } from './audio/soundEngine';
import {
  clearSf2,
  loadSf2,
  saveSf2,
  Sf2Metadata,
} from './storage/sf2Store';
import { TransportBar } from './components/TransportBar';
import { StyleDnaDeck } from './components/StyleDnaDeck';
import { DrumMatrix } from './components/DrumMatrix';
import { MixerFxRack } from './components/MixerFxRack';

const DEFAULT_PRESET = BUILT_IN_PRESETS[0]; // Mars Loner (6/8, 120 BPM, C Major)

function cloneOverrides(
  pack: StyleDnaPack,
  sig: TimeSignature
): DrumPattern {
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

  // Per-time-signature manual drum matrix overrides
  const [drumOverride68, setDrumOverride68] = useState<DrumPattern | null>(() =>
    cloneOverrides(DEFAULT_PRESET, '6/8')
  );
  const [drumOverride44, setDrumOverride44] = useState<DrumPattern | null>(() =>
    cloneOverrides(DEFAULT_PRESET, '4/4')
  );

  // Mixer state
  const [mixer, setMixer] = useState<Record<TrackId, TrackMixerState>>({
    drums: { volume: 88, muted: false, solo: false },
    bass: { volume: 82, muted: false, solo: false },
    keys: { volume: 78, muted: false, solo: false },
  });

  // Groove & FX Rack
  const [humanize, setHumanize] = useState<number>(35);
  const [reverb, setReverb] = useState<number>(28);
  const [chorus, setChorus] = useState<number>(22);
  const [tone, setTone] = useState<number>(76);

  // Transport & playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentBar, setCurrentBar] = useState<number>(0);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [engineMode, setEngineMode] = useState<EngineMode>('SAMPLE');

  // SF2 persistence & status
  const [sf2Meta, setSf2Meta] = useState<Sf2Metadata | null>(null);
  const [sf2Loading, setSf2Loading] = useState<boolean>(false);
  const [sf2Status, setSf2Status] = useState<string | null>(null);
  const [dnaStatus, setDnaStatus] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);

  const engineRef = useRef<SoundEngine | null>(null);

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

  const activeDrums = useMemo(() => {
    const override = timeSig === '6/8' ? drumOverride68 : drumOverride44;
    const expectedLen = getStepsPerBar(timeSig);
    if (override && override.kick.length === expectedLen) {
      return override;
    }
    return blended.drums;
  }, [timeSig, drumOverride68, drumOverride44, blended.drums]);

  const sequenceConfig: SequenceConfig = useMemo(
    () => ({
      timeSig,
      bpm,
      key: musicalKey,
      bars,
      swing,
      humanize,
      chords: blended.chords,
      drums: activeDrums,
      bass: blended.bass,
      synth: blended.synth,
      bassPatch,
      keysPatch,
      seed: 4201,
      microTimingMs: activePreset.microTimingMs,
      velocityProfile: activePreset.velocityProfile,
      mixer,
    }),
    [
      timeSig,
      bpm,
      musicalKey,
      bars,
      swing,
      humanize,
      blended.chords,
      activeDrums,
      blended.bass,
      blended.synth,
      bassPatch,
      keysPatch,
      activePreset.microTimingMs,
      activePreset.velocityProfile,
      mixer,
    ]
  );

  // Initialize SoundEngine & restore persisted SF2 from IndexedDB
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

    return () => {
      cancelled = true;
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
  }, []);

  const handleSelectBlendPreset = useCallback((id: string) => {
    setBlendPresetId(id);
    setDrumOverride68(null);
    setDrumOverride44(null);
  }, []);

  const handleChangeDensity = useCallback((val: number) => {
    setDensity(val);
    setDrumOverride68(null);
    setDrumOverride44(null);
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
      chords: blended.chords,
      drums68: drumOverride68 ?? activePreset.drums68,
      drums44: drumOverride44 ?? activePreset.drums44,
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
    blended.chords,
    drumOverride68,
    drumOverride44,
    bassPatch,
    keysPatch,
  ]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#090C14] text-[#F8FAFC]">
      <TransportBar
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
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
        currentBar={currentBar}
      />

      <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 px-3 py-3 pb-8 sm:px-4 sm:py-4">
        <StyleDnaDeck
          presets={presets}
          activePresetId={activePresetId}
          blendPresetId={blendPresetId}
          blendPct={blendPct}
          swing={swing}
          density={density}
          chords={blended.chords}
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

        <DrumMatrix
          timeSig={timeSig}
          pattern={activeDrums}
          currentStep={currentStep}
          isPlaying={isPlaying}
          onTogglePad={handleTogglePad}
        />

        <MixerFxRack
          mixer={mixer}
          onChangeTrackMixer={handleChangeTrackMixer}
          bassPatch={bassPatch}
          onChangeBassPatch={setBassPatch}
          keysPatch={keysPatch}
          onChangeKeysPatch={setKeysPatch}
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
      </main>
    </div>
  );
}

export default App;
