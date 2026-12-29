// The only module that knows alphaTab. It is large, so load it with
// import('…/score') and only when a notation file is actually needed.
import { AlphaTabApi, FontFileFormat, NotationElement, PlayerMode, ScrollMode, Settings, StaveProfile, TabRhythmMode, importer, model } from '@coderline/alphatab/core';
import musicFont from '@coderline/alphatab/font/Bravura.woff2?url';
import type { Instrument } from '../api/types';
import { isPlayable } from './chords';
import type { BarNotes } from './detect';
import { markSyllables, usualChordName } from './musicxml';
import { findMelody, guessInstrument, playingStyle, type PlayingStyle } from './roles';
import type { Pitches } from './tuning';
import { writtenLyrics, type Syllable } from './writtenlyrics';

export interface TrackInfo {
  /** Position in the file, counted from 0. */
  index: number;
  name: string;
  instrument: Instrument;
  notes: number;
  /** First and last bar with notes, counted from 1. */
  firstBar: number;
  lastBar: number;
  /** Number of bars with notes. */
  usedBars: number;
  /** How it is played, only for guitars. */
  style?: PlayingStyle;
  capo: number;
  /** Pitches of the open strings, the lowest first. Empty for a piano. */
  tuning: Pitches;
}

/** How to write the chords of a score as text. */
export interface ChordOptions {
  /** Text to put below the chords, may be empty. */
  lyrics: string;
  /** Index of the track that is sung, if there is one. */
  melody?: number;
}

export interface ScoreInfo {
  title: string;
  artist: string;
  tempo: number;
  /** Tracks that can be shown, without percussion and empty ones. */
  tracks: TrackInfo[];
  /** Index of the track that is sung, if there seems to be one. */
  melody?: number;
  /** The notes of all these tracks, to detect chords. */
  bars: BarNotes[];
  /** Lyrics from the file with chords above them, empty if there are none. */
  lyrics: string;
  /** The same as it stands below the notes. */
  syllables: Syllable[];
}

function parse(data: Uint8Array): model.Score {
  const settings = new Settings();
  // The old formats gp3 to gp5 start with a length byte and "FICHIER". They use
  // the Windows character set, newer files are UTF-8.
  if (data[1] === 'F'.charCodeAt(0)) settings.importer.encoding = 'windows-1252';
  return importer.ScoreLoader.loadScoreFromBytes(data, settings);
}

/** Describes a Guitar Pro or MusicXML file. Throws if it cannot be read. */
export async function readScore(data: Uint8Array<ArrayBuffer>): Promise<ScoreInfo> {
  const score = parse(await markSyllables(data));
  const written = writtenChords(score);
  const bars = score.masterBars.map((bar) => ({ ...collectNotes(score, bar), ...(written && { chords: written[bar.index] }) }));
  const tracks = score.tracks
    .map(describeTrack)
    .filter((track) => track !== undefined)
    .map((track) => (track.instrument === 'guitar' ? { ...track, style: playingStyle(bars, track.index) } : track));
  const sung = sungTrack(score);
  const melody = sung?.track ?? findMelody(tracks, bars);
  return {
    title: score.title.trim(),
    artist: score.artist.trim(),
    tempo: Math.round(score.tempo),
    tracks,
    melody,
    bars,
    lyrics: sung ? writtenLyrics(bars, sung.syllables, { melody, notes: score.notices, title: score.title }) : '',
    syllables: sung?.syllables ?? [],
  };
}

function beatsOf(track: model.Track): { beat: model.Beat; bar: number; start: number }[] {
  return track.staves.flatMap((staff) =>
    staff.bars.flatMap((bar) =>
      bar.voices.flatMap((voice) =>
        voice.beats.map((beat) => ({ beat, bar: bar.index, start: beat.playbackStart / bar.masterBar.calculateDuration() })),
      ),
    ),
  );
}

/** Chord symbols by bar, from the track that has most of them. */
function writtenChords(score: model.Score): { name: string; start: number }[][] | undefined {
  const byTrack = score.tracks.map((track) =>
    beatsOf(track).flatMap(({ beat, bar, start }) => {
      const name = usualChordName(beat.chord?.name ?? '');
      return isPlayable(name) ? [{ name, bar, start }] : [];
    }),
  );
  const most = byTrack.reduce((best, chords) => (chords.length > best.length ? chords : best), []);
  // A single symbol does not tell the chords of a song.
  if (most.length < 2) return undefined;
  return score.masterBars.map(({ index }) =>
    most.filter(({ bar }) => bar === index).map(({ name, start }) => ({ name, start })).sort((a, b) => a.start - b.start),
  );
}

/** The track with the most text below its notes. */
function sungTrack(score: model.Score): { track: number; syllables: Syllable[] } | undefined {
  const byTrack = score.tracks.map((track) => ({
    track: track.index,
    syllables: beatsOf(track)
      .flatMap(({ beat, bar, start }) => (beat.lyrics?.some((text) => text.trim()) ? [{ time: bar + start, verses: beat.lyrics }] : []))
      .sort((a, b) => a.time - b.time),
  }));
  return byTrack.filter(({ syllables }) => syllables.length).sort((a, b) => b.syllables.length - a.syllables.length)[0];
}

/** All notes of one bar that have a pitch, from every track. */
function collectNotes(score: model.Score, masterBar: model.MasterBar): BarNotes {
  const length = masterBar.calculateDuration();
  const notes = score.tracks.flatMap((track) =>
    track.staves
      .filter((staff) => !staff.isPercussion)
      .flatMap((staff) => staff.bars[masterBar.index]?.voices ?? [])
      .flatMap((voice) => voice.beats)
      .flatMap((beat) =>
        beat.notes.map((note) => ({
          pitch: note.realValue,
          start: beat.playbackStart / length,
          duration: beat.playbackDuration / length,
          track: track.index,
          tied: note.isTieDestination,
        })),
      ),
  );
  return { section: masterBar.section?.text.trim() ?? '', notes };
}

/** Pitches of the open strings. The file has the highest one first. */
const openStrings = (staff: model.Staff): Pitches => (staff.isStringed ? staff.tuning.toReversed() : []);

function describeTrack(track: model.Track): TrackInfo | undefined {
  if (track.staves.some((staff) => staff.isPercussion)) return undefined;
  let notes = 0;
  const bars = new Set<number>();
  for (const staff of track.staves) {
    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          if (beat.notes.length === 0) continue;
          notes += beat.notes.length;
          bars.add(bar.index + 1);
        }
      }
    }
  }
  if (notes === 0) return undefined;
  const staff = track.staves[0]!;
  const instrument = guessInstrument(track.name, track.playbackInfo.program, staff.isStringed);
  return {
    index: track.index,
    name: track.name.trim(),
    instrument,
    notes,
    firstBar: Math.min(...bars),
    lastBar: Math.max(...bars),
    usedBars: bars.size,
    capo: staff.capo,
    tuning: instrument === 'guitar' ? openStrings(staff) : [], // Some files give a piano strings, too.
  };
}

/** The page shows these itself, or they only repeat the arrangement's name. */
const hiddenElements = [
  NotationElement.ScoreTitle,
  NotationElement.ScoreSubTitle,
  NotationElement.ScoreArtist,
  NotationElement.ScoreAlbum,
  NotationElement.ScoreWords,
  NotationElement.ScoreMusic,
  NotationElement.ScoreWordsAndMusic,
  NotationElement.ScoreCopyright,
  NotationElement.TrackNames,
  NotationElement.GuitarTuning,
  NotationElement.ChordDiagrams, // Only some files have them, and the version with chords shows them on a tap.
];

/**
 * Left out of tabs, which only answer where to put the fingers.
 */
const hiddenInTab = [
  NotationElement.EffectDynamics,
  NotationElement.EffectCrescendo,
  NotationElement.EffectFadeIn,
  NotationElement.EffectOttavia,
  NotationElement.EffectPickStroke,
  NotationElement.EffectSustainPedal,
  NotationElement.EffectWahPedal,
  NotationElement.EffectTripletFeel,
];

/** Converts any CSS color to the format of alphaTab. */
function cssColor(element: HTMLElement, variable: string): model.Color {
  const probe = document.createElement('span');
  probe.style.color = `var(${variable})`;
  element.append(probe);
  const [r, g, b] = getComputedStyle(probe).color.match(/[\d.]+/g)!.map(Number);
  probe.remove();
  return new model.Color(r!, g!, b!);
}

/** Hides the rests of a tab, which are signs of standard notation. */
function hideRests(track: model.Track) {
  const invisible = new model.Color(0, 0, 0, 0);
  const rests = track.staves
    .flatMap((staff) => staff.bars)
    .flatMap((bar) => bar.voices)
    .flatMap((voice) => voice.beats)
    .filter((beat) => beat.isRest);
  for (const beat of rests) {
    beat.style = new model.BeatStyle();
    beat.style.colors.set(model.BeatSubElement.GuitarTabRests, invisible);
    beat.dots = 0; // Dots are drawn separately.
  }
}

/** Whether two bars of a tab next to each other stay readable on a phone. */
function fitsTwoBars(track: model.Track): boolean {
  const MOST_BEATS = 8;
  const counts = track.staves
    .flatMap((staff) => staff.bars)
    .map((bar) => Math.max(0, ...bar.voices.map((voice) => voice.beats.filter((beat) => !beat.isRest).length)))
    .filter((count) => count > 0);
  // A few fuller bars are fine.
  return counts.filter((count) => count > MOST_BEATS).length <= counts.length / 10;
}

export interface DrawOptions {
  track: number;
  /** Guitar is shown as tab, piano as standard notation. */
  instrument: Instrument;
  /** Factor for the normal size. */
  scale: number;
  /** Part to draw, counted from 1. Otherwise everything. */
  bars?: { first: number; count: number };
  onError(error: unknown): void;
  /** Reports the tuning of the track, if it is shown as tab. */
  onTuning?(pitches: Pitches): void;
}

/** Draws one track into the element. Returns a function that removes it again. */
export function drawScore(element: HTMLElement, data: Uint8Array, options: DrawOptions): () => void {
  const score = parse(data);
  const track = score.tracks[options.track];
  if (!track) throw new Error(`track ${options.track} does not exist`);

  // Tracks without strings have no tab, whatever the arrangement says.
  const asTab = options.instrument === 'guitar' && track.staves.some((staff) => staff.isStringed);

  if (asTab) options.onTuning?.(openStrings(track.staves.find((staff) => staff.isStringed)!));

  // Several bars of silence in a row become one with their number.
  score.stylesheet.perTrackMultiBarRest = new Set([track.index]);
  if (asTab) {
    hideRests(track);
    // Saying "TAB" once is enough, the room is better used for the notes.
    score.stylesheet.tabConfig.clef = { systemDisplay: model.SystemDisplay.FirstSystemOnly };
  }

  const settings = new Settings();
  settings.core.useWorkers = false;
  settings.core.smuflFontSources = new Map([[FontFileFormat.Woff2, musicFont]]);
  settings.player.playerMode = PlayerMode.Disabled;
  settings.player.scrollMode = ScrollMode.Off; // Otherwise the page jumps to the first bar.
  settings.display.staveProfile = asTab ? StaveProfile.Tab : StaveProfile.Score;
  const isNarrow = element.clientWidth < 600;
  settings.display.scale = (isNarrow ? 0.85 : 1) * options.scale;
  if (isNarrow && asTab && options.scale <= 1 && fitsTwoBars(track)) settings.display.barsPerRow = 2;
  if (options.bars) {
    settings.display.startBar = options.bars.first;
    settings.display.barCount = options.bars.count;
  }
  settings.display.padding = [12, 0]; // Room for the bar numbers left of the staff.
  settings.notation.rhythmMode = TabRhythmMode.Hidden;
  const hidden = asTab ? [...hiddenElements, ...hiddenInTab] : hiddenElements;
  for (const name of hidden) settings.notation.elements.set(name, false);

  const resources = settings.display.resources;
  const ink = cssColor(element, '--ink');
  const line = cssColor(element, '--muted');
  resources.mainGlyphColor = ink;
  resources.secondaryGlyphColor = line;
  resources.scoreInfoColor = ink;
  resources.staffLineColor = line;
  // Clearly stronger than the strings, or bars are hard to tell apart.
  resources.barSeparatorColor = ink;
  resources.engravingSettings.thinBarlineThickness = 2.5;
  resources.barNumberColor = cssColor(element, '--mark');
  // Bold fret numbers can be read from a distance.
  const bold = (size: number) => new model.Font('Arial, sans-serif', size, model.FontStyle.Plain, model.FontWeight.Bold);
  resources.tablatureFont = bold(16);
  resources.graceFont = bold(13);

  const api = new AlphaTabApi(element, settings);
  api.error.on(options.onError);
  api.renderScore(score, [track.index]);
  return () => {
    api.destroy();
    element.replaceChildren();
  };
}
