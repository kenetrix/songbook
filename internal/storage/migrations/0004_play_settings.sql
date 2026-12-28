-- How each user plays an arrangement. A missing row means nothing was changed.
CREATE TABLE play_settings (
    user_id        INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    arrangement_id INTEGER NOT NULL REFERENCES arrangements (id) ON DELETE CASCADE,
    transpose      INTEGER NOT NULL, -- semitones
    capo           INTEGER,          -- NULL means as written
    scroll_speed   INTEGER NOT NULL, -- 0 means not chosen
    PRIMARY KEY (user_id, arrangement_id)
) WITHOUT ROWID;
CREATE INDEX play_settings_arrangement ON play_settings (arrangement_id);
