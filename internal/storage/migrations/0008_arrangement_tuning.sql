-- MIDI pitches of the open guitar strings, the lowest first and separated by
-- spaces. Empty for the standard tuning.
ALTER TABLE arrangements ADD COLUMN tuning TEXT NOT NULL DEFAULT '';
