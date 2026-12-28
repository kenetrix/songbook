-- Tracks may also come from MusicXML files now.
UPDATE arrangements SET kind = 'score' WHERE kind = 'guitarpro';

-- Images of sheet music, in the order in which they are read.
CREATE TABLE arrangement_pages (
    arrangement_id INTEGER NOT NULL REFERENCES arrangements (id) ON DELETE CASCADE,
    position       INTEGER NOT NULL,
    file_id        INTEGER NOT NULL REFERENCES files (id),
    PRIMARY KEY (arrangement_id, position)
) WITHOUT ROWID;
CREATE INDEX arrangement_pages_file ON arrangement_pages (file_id);
