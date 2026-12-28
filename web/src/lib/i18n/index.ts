// All user-facing text comes from here. To add a language, create another file
// that satisfies `Messages` and choose between them in this module.
import { de } from './de';

export type Messages = typeof de;

export const t: Messages = de;
