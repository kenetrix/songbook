CREATE TABLE songs (
    id         INTEGER PRIMARY KEY,
    title      TEXT    NOT NULL,
    artist     TEXT    NOT NULL DEFAULT '',
    note       TEXT    NOT NULL DEFAULT '',
    favorite   INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, -- Unix milliseconds
    updated_at INTEGER NOT NULL
);

CREATE TABLE arrangements (
    id         INTEGER PRIMARY KEY,
    song_id    INTEGER NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
    position   INTEGER NOT NULL,
    name       TEXT    NOT NULL DEFAULT '',
    instrument TEXT    NOT NULL,
    kind       TEXT    NOT NULL,
    content    TEXT    NOT NULL DEFAULT '',
    key        TEXT    NOT NULL DEFAULT '',
    tempo      INTEGER NOT NULL DEFAULT 0,
    capo       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX arrangements_song ON arrangements (song_id, position);

-- Full-text index on title and artist, kept in sync by triggers.
CREATE VIRTUAL TABLE songs_fts USING fts5 (
    title, artist,
    content = 'songs', content_rowid = 'id',
    tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER songs_fts_insert AFTER INSERT ON songs BEGIN
    INSERT INTO songs_fts (rowid, title, artist) VALUES (new.id, new.title, new.artist);
END;
CREATE TRIGGER songs_fts_delete AFTER DELETE ON songs BEGIN
    INSERT INTO songs_fts (songs_fts, rowid, title, artist) VALUES ('delete', old.id, old.title, old.artist);
END;
CREATE TRIGGER songs_fts_update AFTER UPDATE OF title, artist ON songs BEGIN
    INSERT INTO songs_fts (songs_fts, rowid, title, artist) VALUES ('delete', old.id, old.title, old.artist);
    INSERT INTO songs_fts (rowid, title, artist) VALUES (new.id, new.title, new.artist);
END;

-- There is exactly one account, hence at most one row.
CREATE TABLE credentials (
    id            INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL
);

CREATE TABLE sessions (
    token_hash BLOB    PRIMARY KEY, -- SHA-256, the token itself is never stored
    user_agent TEXT    NOT NULL,
    created_at INTEGER NOT NULL,
    renewed_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
) WITHOUT ROWID;
