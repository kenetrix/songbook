-- What others see instead of the name for logging in. Empty if it is the same.
ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
