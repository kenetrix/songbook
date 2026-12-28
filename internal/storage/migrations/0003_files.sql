-- Uploaded notation files. AUTOINCREMENT keeps IDs of deleted files from being
-- reused, so an ID always refers to the same content.
CREATE TABLE files (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    data        BLOB    NOT NULL,
    uploaded_by INTEGER REFERENCES users (id) ON DELETE SET NULL,
    created_at  INTEGER NOT NULL
);

-- Several arrangements may show different tracks of the same file.
ALTER TABLE arrangements ADD COLUMN file_id INTEGER REFERENCES files (id);
ALTER TABLE arrangements ADD COLUMN track INTEGER NOT NULL DEFAULT 0;
CREATE INDEX arrangements_file ON arrangements (file_id);
