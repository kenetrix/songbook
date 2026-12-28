-- A playful title that users choose from a list. Empty without one.
ALTER TABLE users ADD COLUMN title TEXT NOT NULL DEFAULT '';
