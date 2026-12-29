// Counterpart of the JSON types in internal/httpapi (songs, requests, users).

export type Instrument = 'guitar' | 'piano';
export type Kind = 'lyrics' | 'chords' | 'tab' | 'score' | 'pages';

export interface SongSummary {
  id: number;
  title: string;
  artist: string;
  favorite: boolean;
  key: string;
  instruments: Instrument[];
}

export interface Arrangement {
  /** 0 until the arrangement has been saved. */
  id: number;
  name: string;
  /** Only matters for the kind score. Everything else is for all instruments of the song. */
  instrument: Instrument;
  kind: Kind;
  content: string;
  key: string;
  /** Beats per minute, 0 means unspecified. */
  tempo: number;
  capo: number;
  /** Pitches of the open guitar strings, see lib/music/tuning. Empty for the standard tuning. */
  tuning: string;
  /** Uploaded file and its track, counted from 0. Only for the kind score, otherwise 0. */
  fileId: number;
  track: number;
  /** Uploaded images. Only for the kind pages, otherwise empty. */
  pages: number[];
}

export interface SongInput {
  title: string;
  artist: string;
  note: string;
  /** Free keywords, the same for everybody. */
  tags: string[];
  /** What the song can be played on, at least one. */
  instruments: Instrument[];
  arrangements: Arrangement[];
}

export interface Song extends SongInput {
  id: number;
  favorite: boolean;
  status: SongStatus;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  /** How the current user plays the arrangements, by their ID. */
  playSettings: Record<number, PlaySettings>;
}

export interface PlaySettings {
  /** Semitones to move the sounding key. */
  transpose: number;
  /** null keeps the capo of the arrangement. */
  capo: number | null;
  /** Step of the auto-scroll, 0 if not chosen. */
  scrollSpeed: number;
}

export type SongStatus = 'published' | 'pending' | 'rejected';

/** A requested song and its review state. */
export interface SongRequest {
  id: number;
  title: string;
  artist: string;
  status: SongStatus;
  reviewNote: string;
  /** Empty if the account has been deleted. */
  requestedBy: string;
  createdAt: string;
}

/** Playful titles that users choose from, the same as in internal/auth/user.go. */
export const userTitles = [
  'rockstar', 'newbie', 'shy', 'campfireHero', 'keyWizard', 'stringAcrobat', 'headbanger', 'showerSinger', 'virtuoso', 'nightOwl',
] as const;
export type UserTitle = (typeof userTitles)[number];

export interface User {
  id: number;
  /** For logging in. */
  name: string;
  /** What others see. Empty if that is the name. */
  displayName: string;
  title: UserTitle | '';
  role: 'admin' | 'member';
  /** Whether logging in needs a code as well. */
  secondFactor: boolean;
  /** Whether the external login leads to this account. */
  linked: boolean;
  createdAt: string;
}

/** Token of a one-time link. */
export interface InviteLink {
  token: string;
  expiresAt: string;
}
