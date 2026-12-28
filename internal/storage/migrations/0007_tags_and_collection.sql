CREATE TABLE song_tags (
    song_id INTEGER NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
    name    TEXT NOT NULL,
    PRIMARY KEY (song_id, name)
) WITHOUT ROWID;
CREATE INDEX song_tags_name ON song_tags (name);

-- Which piece of the free collection a song was made from, empty for all others.
ALTER TABLE songs ADD COLUMN collection_id TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX songs_collection_id ON songs (collection_id) WHERE collection_id <> '';
