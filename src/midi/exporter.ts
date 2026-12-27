import {
  getBassPatchMeta,
  getKeysPatchMeta,
  PPQN,
  TIME_SIGNATURE_META_BYTES,
} from '../data/styleDna';
import {
  buildPatternSequence,
  buildSongSequence,
  getEffectiveBpm,
  SequenceConfig,
  TrackId,
} from './patternEngine';
import type { SongSection } from '../data/songSections';

interface RawMidiEvent {
  tick: number;
  priority: number; // lower sorts first at same tick
  bytes: number[];
}

export function writeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const buffer = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    buffer.push((v & 0x7f) | 0x80);
    v >>= 7;
  }
  buffer.reverse();
  return buffer;
}

function writeUint16BE(value: number): number[] {
  return [(value >> 8) & 0xff, value & 0xff];
}

function writeUint32BE(value: number): number[] {
  return [
    (value >> 24) & 0xff,
    (value >> 16) & 0xff,
    (value >> 8) & 0xff,
    value & 0xff,
  ];
}

function textBytes(str: string): number[] {
  return Array.from(str).map((ch) => ch.charCodeAt(0) & 0x7f);
}

function metaEvent(type: number, data: readonly number[]): number[] {
  return [0xff, type, ...writeVarLen(data.length), ...data];
}

function buildTrackChunk(rawEvents: RawMidiEvent[]): number[] {
  const sorted = [...rawEvents].sort(
    (a, b) => a.tick - b.tick || a.priority - b.priority
  );
  const trackData: number[] = [];
  let prevTick = 0;

  for (const ev of sorted) {
    const tick = Math.max(prevTick, Math.round(ev.tick));
    const delta = tick - prevTick;
    prevTick = tick;
    trackData.push(...writeVarLen(delta), ...ev.bytes);
  }

  // End of Track meta event
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  return [
    0x4d, 0x54, 0x72, 0x6b, // "MTrk"
    ...writeUint32BE(trackData.length),
    ...trackData,
  ];
}

function buildConductorChunk(config: SequenceConfig, label = 'MIDI Blender Studio'): number[] {
  const effectiveBpm = getEffectiveBpm(config.bpm, config.halfTime);
  const microsecondsPerQuarter = Math.round(
    60_000_000 / Math.max(20, Math.min(240, effectiveBpm))
  );
  const conductorEvents: RawMidiEvent[] = [
    {
      tick: 0,
      priority: 0,
      bytes: metaEvent(0x03, textBytes(label)),
    },
    {
      tick: 0,
      priority: 1,
      bytes: [...TIME_SIGNATURE_META_BYTES[config.timeSig]],
    },
    {
      tick: 0,
      priority: 2,
      bytes: [
        0xff,
        0x51,
        0x03,
        (microsecondsPerQuarter >> 16) & 0xff,
        (microsecondsPerQuarter >> 8) & 0xff,
        microsecondsPerQuarter & 0xff,
      ],
    },
  ];
  return buildTrackChunk(conductorEvents);
}

function getTrackExportMeta(
  track: TrackId,
  config: SequenceConfig
): { name: string; channel: number; gmProgram: number } {
  if (track === 'drums') {
    return { name: 'DRUMS', channel: 9, gmProgram: 0 };
  }
  if (track === 'bass') {
    return {
      name: 'BASS',
      channel: 0,
      gmProgram: getBassPatchMeta(config.bassPatch).gmProgram,
    };
  }
  return {
    name: 'KEYS/GUITAR',
    channel: 1,
    gmProgram: getKeysPatchMeta(config.keysPatch).gmProgram,
  };
}

function buildTrackEvents(
  trackId: TrackId,
  trackName: string,
  channel: number,
  gmProgram: number,
  sequenceEvents: ReturnType<typeof buildPatternSequence>['events']
): RawMidiEvent[] {
  const out: RawMidiEvent[] = [
    { tick: 0, priority: 0, bytes: metaEvent(0x03, textBytes(trackName)) },
    { tick: 0, priority: 1, bytes: [0xc0 | (channel & 0x0f), gmProgram & 0x7f] },
  ];

  for (const ev of sequenceEvents) {
    if (ev.track !== trackId) continue;
    const note = ev.midiNote & 0x7f;
    const vel = Math.max(1, Math.min(127, Math.round(ev.velocity)));
    out.push({
      tick: ev.startTick,
      priority: 3,
      bytes: [0x90 | (channel & 0x0f), note, vel],
    });
    out.push({
      tick: ev.startTick + Math.max(1, ev.durationTicks),
      priority: 2,
      bytes: [0x80 | (channel & 0x0f), note, 0],
    });
  }

  return out;
}

function triggerBlobDownload(bytes: Uint8Array, safeName: string): string {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return safeName;
}

/**
 * Exports multitrack Standard MIDI File (SMF Type 1) bytes with exact
 * Time Signature Meta Event, Tempo Meta Event, GM Program Changes, and
 * humanized note tick offsets & velocities matching live audio playback.
 */
export function exportMidiBytes(config: SequenceConfig): Uint8Array {
  const ppqn = config.ppqn ?? PPQN;
  const sequence = buildPatternSequence({ ...config, ppqn });

  const track0 = buildConductorChunk(config, 'MIDI Blender Studio');
  const drumsMeta = getTrackExportMeta('drums', config);
  const bassMeta = getTrackExportMeta('bass', config);
  const keysMeta = getTrackExportMeta('keys', config);

  const track1 = buildTrackChunk(
    buildTrackEvents('drums', drumsMeta.name, drumsMeta.channel, drumsMeta.gmProgram, sequence.events)
  );
  const track2 = buildTrackChunk(
    buildTrackEvents('bass', bassMeta.name, bassMeta.channel, bassMeta.gmProgram, sequence.events)
  );
  const track3 = buildTrackChunk(
    buildTrackEvents('keys', keysMeta.name, keysMeta.channel, keysMeta.gmProgram, sequence.events)
  );

  // Header chunk: MThd, length=6, format=1 (SMF Type 1), ntrks=4, division=PPQN
  const header = [
    0x4d, 0x54, 0x68, 0x64, // "MThd"
    ...writeUint32BE(6),
    ...writeUint16BE(1),
    ...writeUint16BE(4),
    ...writeUint16BE(ppqn),
  ];

  return new Uint8Array([...header, ...track0, ...track1, ...track2, ...track3]);
}

/**
 * Exports a single-track SMF Type 1 .mid file (Conductor + 1 target track only).
 * Forces the target track audible even if muted in the live mixer.
 */
export function exportSingleTrackMidiBytes(
  config: SequenceConfig,
  track: TrackId
): Uint8Array {
  const ppqn = config.ppqn ?? PPQN;
  const isolatedMixer = {
    drums: { volume: config.mixer?.drums?.volume ?? 88, muted: track !== 'drums', solo: false },
    bass: { volume: config.mixer?.bass?.volume ?? 82, muted: track !== 'bass', solo: false },
    keys: { volume: config.mixer?.keys?.volume ?? 78, muted: track !== 'keys', solo: false },
  };
  const sequence = buildPatternSequence({ ...config, ppqn, mixer: isolatedMixer });
  const meta = getTrackExportMeta(track, config);

  const track0 = buildConductorChunk(config, `MIDI Blender Studio - ${meta.name}`);
  const track1 = buildTrackChunk(
    buildTrackEvents(track, meta.name, meta.channel, meta.gmProgram, sequence.events)
  );

  // Header chunk: MThd, length=6, format=1 (SMF Type 1), ntrks=2, division=PPQN
  const header = [
    0x4d, 0x54, 0x68, 0x64, // "MThd"
    ...writeUint32BE(6),
    ...writeUint16BE(1),
    ...writeUint16BE(2),
    ...writeUint16BE(ppqn),
  ];

  return new Uint8Array([...header, ...track0, ...track1]);
}

export function downloadMidiFile(config: SequenceConfig, filename?: string): string {
  const bytes = exportMidiBytes(config);
  const sigSlug = config.timeSig.replace('/', '-');
  const effBpm = getEffectiveBpm(config.bpm, config.halfTime);
  const tempoSlug = config.halfTime ? `${effBpm}bpm-half` : `${config.bpm}bpm`;
  const safeName =
    filename ??
    `midi-blender-${sigSlug}-${config.key}-${tempoSlug}-${config.bars}bars.mid`;
  return triggerBlobDownload(bytes, safeName);
}

export function downloadTrackMidiFile(
  config: SequenceConfig,
  track: TrackId,
  filename?: string
): string {
  const bytes = exportSingleTrackMidiBytes(config, track);
  const sigSlug = config.timeSig.replace('/', '-');
  const effBpm = getEffectiveBpm(config.bpm, config.halfTime);
  const tempoSlug = config.halfTime ? `${effBpm}bpm-half` : `${config.bpm}bpm`;
  const safeName =
    filename ??
    `midi-blender-${track}-${sigSlug}-${config.key}-${tempoSlug}-${config.bars}bars.mid`;
  return triggerBlobDownload(bytes, safeName);
}

/**
 * Exports continuous multi-section SMF Type 1 .mid bytes across all SongSections.
 */
export function exportSongMidiBytes(
  sections: SongSection[],
  baseConfig: Omit<SequenceConfig, 'bars' | 'chords' | 'drums' | 'autoFill'>
): Uint8Array {
  const ppqn = baseConfig.ppqn ?? PPQN;
  const sequence = buildSongSequence(sections, { ...baseConfig, ppqn });
  const stubConfig: SequenceConfig = {
    ...baseConfig,
    ppqn,
    bars: sections.reduce((sum, s) => sum + s.bars, 0),
    chords: sections[0]?.chords ?? ['Imaj7'],
    drums: sections[0]?.drumPattern ?? {
      kick: [],
      snare: [],
      hihatClosed: [],
      hihatOpen: [],
      perc: [],
    },
  };

  const track0 = buildConductorChunk(stubConfig, 'MIDI Blender Studio - Song');
  const drumsMeta = getTrackExportMeta('drums', stubConfig);
  const bassMeta = getTrackExportMeta('bass', stubConfig);
  const keysMeta = getTrackExportMeta('keys', stubConfig);

  const track1 = buildTrackChunk(
    buildTrackEvents('drums', drumsMeta.name, drumsMeta.channel, drumsMeta.gmProgram, sequence.events)
  );
  const track2 = buildTrackChunk(
    buildTrackEvents('bass', bassMeta.name, bassMeta.channel, bassMeta.gmProgram, sequence.events)
  );
  const track3 = buildTrackChunk(
    buildTrackEvents('keys', keysMeta.name, keysMeta.channel, keysMeta.gmProgram, sequence.events)
  );

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    ...writeUint32BE(6),
    ...writeUint16BE(1),
    ...writeUint16BE(4),
    ...writeUint16BE(ppqn),
  ];

  return new Uint8Array([...header, ...track0, ...track1, ...track2, ...track3]);
}

/**
 * Exports a single-track continuous multi-section SMF Type 1 .mid file.
 */
export function exportSingleTrackSongMidiBytes(
  sections: SongSection[],
  baseConfig: Omit<SequenceConfig, 'bars' | 'chords' | 'drums' | 'autoFill'>,
  track: TrackId
): Uint8Array {
  const ppqn = baseConfig.ppqn ?? PPQN;
  const isolatedMixer = {
    drums: { volume: baseConfig.mixer?.drums?.volume ?? 88, muted: track !== 'drums', solo: false },
    bass: { volume: baseConfig.mixer?.bass?.volume ?? 82, muted: track !== 'bass', solo: false },
    keys: { volume: baseConfig.mixer?.keys?.volume ?? 78, muted: track !== 'keys', solo: false },
  };
  const sequence = buildSongSequence(sections, { ...baseConfig, ppqn, mixer: isolatedMixer });
  const stubConfig: SequenceConfig = {
    ...baseConfig,
    ppqn,
    bars: sections.reduce((sum, s) => sum + s.bars, 0),
    chords: sections[0]?.chords ?? ['Imaj7'],
    drums: sections[0]?.drumPattern ?? {
      kick: [],
      snare: [],
      hihatClosed: [],
      hihatOpen: [],
      perc: [],
    },
  };
  const meta = getTrackExportMeta(track, stubConfig);

  const track0 = buildConductorChunk(stubConfig, `MIDI Blender Studio - Song ${meta.name}`);
  const track1 = buildTrackChunk(
    buildTrackEvents(track, meta.name, meta.channel, meta.gmProgram, sequence.events)
  );

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    ...writeUint32BE(6),
    ...writeUint16BE(1),
    ...writeUint16BE(2),
    ...writeUint16BE(ppqn),
  ];

  return new Uint8Array([...header, ...track0, ...track1]);
}

export function downloadSongMidiFile(
  sections: SongSection[],
  baseConfig: Omit<SequenceConfig, 'bars' | 'chords' | 'drums' | 'autoFill'>,
  filename?: string
): string {
  const bytes = exportSongMidiBytes(sections, baseConfig);
  const sigSlug = baseConfig.timeSig.replace('/', '-');
  const effBpm = getEffectiveBpm(baseConfig.bpm, baseConfig.halfTime);
  const tempoSlug = baseConfig.halfTime ? `${effBpm}bpm-half` : `${baseConfig.bpm}bpm`;
  const totalBars = sections.reduce((sum, s) => sum + s.bars, 0);
  const safeName =
    filename ??
    `midi-blender-song-${sigSlug}-${baseConfig.key}-${tempoSlug}-${totalBars}bars.mid`;
  return triggerBlobDownload(bytes, safeName);
}

export function downloadTrackSongMidiFile(
  sections: SongSection[],
  baseConfig: Omit<SequenceConfig, 'bars' | 'chords' | 'drums' | 'autoFill'>,
  track: TrackId,
  filename?: string
): string {
  const bytes = exportSingleTrackSongMidiBytes(sections, baseConfig, track);
  const sigSlug = baseConfig.timeSig.replace('/', '-');
  const effBpm = getEffectiveBpm(baseConfig.bpm, baseConfig.halfTime);
  const tempoSlug = baseConfig.halfTime ? `${effBpm}bpm-half` : `${baseConfig.bpm}bpm`;
  const totalBars = sections.reduce((sum, s) => sum + s.bars, 0);
  const safeName =
    filename ??
    `midi-blender-song-${track}-${sigSlug}-${baseConfig.key}-${tempoSlug}-${totalBars}bars.mid`;
  return triggerBlobDownload(bytes, safeName);
}
