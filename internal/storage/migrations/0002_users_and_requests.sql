CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    name          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    role          TEXT    NOT NULL,
    password_hash TEXT    NOT NULL,
    created_at    INTEGER NOT NULL
);

-- The former single account becomes the admin and keeps its password.
INSERT INTO users (name, role, password_hash, created_at)
SELECT 'admin', 'admin', password_hash, unixepoch() * 1000 FROM credentials;
DROP TABLE credentials;

-- Sessions now belong to a user. Existing ones end, everybody logs in again.
DROP TABLE sessions;
CREATE TABLE sessions (
    token_hash BLOB    PRIMARY KEY, -- SHA-256, the token itself is never stored
    user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    user_agent TEXT    NOT NULL,
    created_at INTEGER NOT NULL,
    renewed_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX sessions_user ON sessions (user_id);

-- One-time links. With a user_id the link resets that user's password,
-- without one it creates a new account.
CREATE TABLE invites (
    token_hash BLOB    PRIMARY KEY,
    user_id    INTEGER REFERENCES users (id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE favorites (
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    song_id INTEGER NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, song_id)
) WITHOUT ROWID;
CREATE INDEX favorites_song ON favorites (song_id);
INSERT INTO favorites (user_id, song_id)
SELECT users.id, songs.id FROM users, songs WHERE songs.favorite = 1;
ALTER TABLE songs DROP COLUMN favorite;

ALTER TABLE songs ADD COLUMN status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE songs ADD COLUMN review_note TEXT NOT NULL DEFAULT '';
ALTER TABLE songs ADD COLUMN requested_by INTEGER REFERENCES users (id) ON DELETE SET NULL;
CREATE INDEX songs_requested_by ON songs (requested_by);
