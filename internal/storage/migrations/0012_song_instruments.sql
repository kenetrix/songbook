-- What a song can be played on. It used to follow from its arrangements.
CREATE TABLE song_instruments (
    song_id INTEGER NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
    name    TEXT NOT NULL,
    PRIMARY KEY (song_id, name)
) WITHOUT ROWID;
CREATE INDEX song_instruments_name ON song_instruments (name);
INSERT INTO song_instruments (song_id, name) SELECT DISTINCT song_id, instrument FROM arrangements;

-- Everything except the tracks of files is for all instruments of the song and
-- then keeps the details for the guitar.
UPDATE arrangements SET instrument = 'guitar'
WHERE kind <> 'score' AND song_id IN (SELECT song_id FROM song_instruments WHERE name = 'guitar');
