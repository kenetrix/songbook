package storage

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"songbook/internal/song"
	"songbook/internal/validation"
)

// Songs stores songs and their arrangements.
type Songs struct{ db *sql.DB }

var _ song.Repository = (*Songs)(nil)

// NewSongs creates the song repository.
func NewSongs(db *sql.DB) *Songs { return &Songs{db: db} }

func (r *Songs) List(ctx context.Context, userID int64, f song.Filter) ([]song.Summary, error) {
	query := `
		SELECT s.id, s.title, s.artist, f.song_id IS NOT NULL,
		       COALESCE((SELECT a.key FROM arrangements a
		                 WHERE a.song_id = s.id ORDER BY a.position LIMIT 1), ''),
		       COALESCE((SELECT group_concat(i.name) FROM song_instruments i
		                 WHERE i.song_id = s.id), '')
		FROM songs s
		LEFT JOIN favorites f ON f.song_id = s.id AND f.user_id = ?`
	where := []string{"s.status = 'published'"}
	args := []any{userID}
	if f.Query != "" {
		where = append(where, "s.id IN (SELECT rowid FROM songs_fts WHERE songs_fts MATCH ?)")
		args = append(args, prefixQuery(f.Query))
	}
	if f.Instrument != "" {
		where = append(where, "EXISTS (SELECT 1 FROM song_instruments i WHERE i.song_id = s.id AND i.name = ?)")
		args = append(args, f.Instrument)
	}
	if f.Tag != "" {
		where = append(where, "EXISTS (SELECT 1 FROM song_tags t WHERE t.song_id = s.id AND t.name = ?)")
		args = append(args, f.Tag)
	}
	if f.FavoriteOnly {
		where = append(where, "f.song_id IS NOT NULL")
	}
	query += " WHERE " + strings.Join(where, " AND ") + " ORDER BY s.id"

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []song.Summary
	for rows.Next() {
		var s song.Summary
		var instruments string
		if err := rows.Scan(&s.ID, &s.Title, &s.Artist, &s.Favorite, &s.Key, &instruments); err != nil {
			return nil, err
		}
		if instruments != "" {
			for name := range strings.SplitSeq(instruments, ",") {
				s.Instruments = append(s.Instruments, song.Instrument(name))
			}
		}
		result = append(result, s)
	}
	return result, rows.Err()
}

// prefixQuery turns free text into an FTS5 search for word beginnings.
// The quotes keep input from being interpreted as FTS syntax.
func prefixQuery(input string) string {
	words := strings.Fields(input)
	for i, w := range words {
		words[i] = `"` + strings.ReplaceAll(w, `"`, `""`) + `"*`
	}
	return strings.Join(words, " ")
}

func (r *Songs) Get(ctx context.Context, userID, id int64) (song.Song, error) {
	s := song.Song{ID: id}
	var created, updated int64
	err := r.db.QueryRowContext(ctx, `
		SELECT title, artist, note, status, review_note, COALESCE(requested_by, 0), created_at, updated_at,
		       EXISTS (SELECT 1 FROM favorites WHERE song_id = songs.id AND user_id = ?)
		FROM songs WHERE id = ?`, userID, id).
		Scan(&s.Title, &s.Artist, &s.Note, &s.Status, &s.ReviewNote, &s.RequestedBy, &created, &updated, &s.Favorite)
	if errors.Is(err, sql.ErrNoRows) {
		return song.Song{}, song.ErrNotFound
	}
	if err != nil {
		return song.Song{}, err
	}
	s.CreatedAt, s.UpdatedAt = fromMillis(created), fromMillis(updated)

	rows, err := r.db.QueryContext(ctx, `
		SELECT id, name, instrument, kind, content, key, tempo, capo, tuning, COALESCE(file_id, 0), track
		FROM arrangements WHERE song_id = ? ORDER BY position`, id)
	if err != nil {
		return song.Song{}, err
	}
	defer rows.Close()
	for rows.Next() {
		var a song.Arrangement
		if err := rows.Scan(&a.ID, &a.Name, &a.Instrument, &a.Kind, &a.Content, &a.Key, &a.Tempo, &a.Capo, &a.Tuning,
			&a.FileID, &a.Track); err != nil {
			return song.Song{}, err
		}
		a.Pages = []int64{}
		s.Arrangements = append(s.Arrangements, a)
	}
	if err := rows.Err(); err != nil {
		return song.Song{}, err
	}
	if err := r.loadPages(ctx, &s); err != nil {
		return song.Song{}, err
	}
	if s.Tags, err = r.texts(ctx, `SELECT name FROM song_tags WHERE song_id = ? ORDER BY name`, id); err != nil {
		return song.Song{}, err
	}
	instruments, err := r.texts(ctx, `SELECT name FROM song_instruments WHERE song_id = ? ORDER BY name`, id)
	if err != nil {
		return song.Song{}, err
	}
	for _, name := range instruments {
		s.Instruments = append(s.Instruments, song.Instrument(name))
	}
	s.PlaySettings, err = r.playSettings(ctx, userID, id)
	return s, err
}

// Tags implements song.Repository.
func (r *Songs) Tags(ctx context.Context) ([]string, error) {
	return r.texts(ctx, `
		SELECT DISTINCT t.name FROM song_tags t JOIN songs s ON s.id = t.song_id
		WHERE s.status = 'published'`)
}

// texts runs a query for a single text column.
func (r *Songs) texts(ctx context.Context, query string, args ...any) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []string{}
	for rows.Next() {
		var text string
		if err := rows.Scan(&text); err != nil {
			return nil, err
		}
		result = append(result, text)
	}
	return result, rows.Err()
}

func replaceTags(ctx context.Context, tx *sql.Tx, songID int64, tags []string) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM song_tags WHERE song_id = ?`, songID); err != nil {
		return err
	}
	for _, tag := range tags {
		if _, err := tx.ExecContext(ctx, `INSERT INTO song_tags (song_id, name) VALUES (?, ?)`, songID, tag); err != nil {
			return err
		}
	}
	return nil
}

func replaceInstruments(ctx context.Context, tx *sql.Tx, songID int64, instruments []song.Instrument) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM song_instruments WHERE song_id = ?`, songID); err != nil {
		return err
	}
	for _, name := range instruments {
		if _, err := tx.ExecContext(ctx, `INSERT INTO song_instruments (song_id, name) VALUES (?, ?)`, songID, name); err != nil {
			return err
		}
	}
	return nil
}

// loadPages adds the pages to the arrangements of a song.
func (r *Songs) loadPages(ctx context.Context, s *song.Song) error {
	rows, err := r.db.QueryContext(ctx, `
		SELECT p.arrangement_id, p.file_id
		FROM arrangement_pages p JOIN arrangements a ON a.id = p.arrangement_id
		WHERE a.song_id = ? ORDER BY p.arrangement_id, p.position`, s.ID)
	if err != nil {
		return err
	}
	defer rows.Close()
	pages := map[int64][]int64{}
	for rows.Next() {
		var arrangement, file int64
		if err := rows.Scan(&arrangement, &file); err != nil {
			return err
		}
		pages[arrangement] = append(pages[arrangement], file)
	}
	for i := range s.Arrangements {
		if found := pages[s.Arrangements[i].ID]; found != nil {
			s.Arrangements[i].Pages = found
		}
	}
	return rows.Err()
}

func (r *Songs) Create(ctx context.Context, s song.Song) (int64, error) {
	var id int64
	err := inTx(ctx, r.db, func(tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx, `
			INSERT INTO songs (title, artist, note, status, requested_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, NULLIF(?, 0), ?, ?)`,
			s.Title, s.Artist, s.Note, s.Status, s.RequestedBy, toMillis(s.CreatedAt), toMillis(s.UpdatedAt))
		if err != nil {
			return err
		}
		if id, err = res.LastInsertId(); err != nil {
			return err
		}
		for pos, a := range s.Arrangements {
			if err := insertArrangement(ctx, tx, id, pos, a); err != nil {
				return err
			}
		}
		if err := replaceInstruments(ctx, tx, id, s.Instruments); err != nil {
			return err
		}
		return replaceTags(ctx, tx, id, s.Tags)
	})
	return id, err
}

func (r *Songs) Update(ctx context.Context, s song.Song) error {
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx,
			`UPDATE songs SET title = ?, artist = ?, note = ?, updated_at = ? WHERE id = ?`,
			s.Title, s.Artist, s.Note, toMillis(s.UpdatedAt), s.ID)
		if err := requireRow(res, err); err != nil {
			return err
		}
		if err := deleteMissingArrangements(ctx, tx, s); err != nil {
			return err
		}
		for pos, a := range s.Arrangements {
			if a.ID == 0 {
				err = insertArrangement(ctx, tx, s.ID, pos, a)
			} else {
				err = updateArrangement(ctx, tx, s.ID, pos, a)
			}
			if err != nil {
				return err
			}
		}
		if err := replaceInstruments(ctx, tx, s.ID, s.Instruments); err != nil {
			return err
		}
		return replaceTags(ctx, tx, s.ID, s.Tags)
	})
}

func (r *Songs) SetFavorite(ctx context.Context, userID, id int64, favorite bool) error {
	if !favorite {
		_, err := r.db.ExecContext(ctx, `DELETE FROM favorites WHERE user_id = ? AND song_id = ?`, userID, id)
		return err
	}
	// The no-op update makes an existing favorite count as an affected row.
	return requireRow(r.db.ExecContext(ctx, `
		INSERT INTO favorites (user_id, song_id)
		SELECT ?, id FROM songs WHERE id = ? AND status = 'published'
		ON CONFLICT DO UPDATE SET song_id = excluded.song_id`, userID, id))
}

func (r *Songs) Delete(ctx context.Context, id int64) error {
	return requireRow(r.db.ExecContext(ctx, `DELETE FROM songs WHERE id = ?`, id))
}

func insertArrangement(ctx context.Context, tx *sql.Tx, songID int64, pos int, a song.Arrangement) error {
	res, err := tx.ExecContext(ctx, `
		INSERT INTO arrangements (song_id, position, name, instrument, kind, content, key, tempo, capo, tuning, file_id, track)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULLIF(?, 0), ?)`,
		songID, pos, a.Name, a.Instrument, a.Kind, a.Content, a.Key, a.Tempo, a.Capo, a.Tuning, a.FileID, a.Track)
	if err != nil {
		return err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return err
	}
	return insertPages(ctx, tx, id, a.Pages)
}

func insertPages(ctx context.Context, tx *sql.Tx, arrangementID int64, pages []int64) error {
	for pos, file := range pages {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO arrangement_pages (arrangement_id, position, file_id) VALUES (?, ?, ?)`,
			arrangementID, pos, file); err != nil {
			return err
		}
	}
	return nil
}

func updateArrangement(ctx context.Context, tx *sql.Tx, songID int64, pos int, a song.Arrangement) error {
	err := requireRow(tx.ExecContext(ctx, `
		UPDATE arrangements
		SET position = ?, name = ?, instrument = ?, kind = ?, content = ?, key = ?, tempo = ?, capo = ?, tuning = ?,
		    file_id = NULLIF(?, 0), track = ?
		WHERE id = ? AND song_id = ?`,
		pos, a.Name, a.Instrument, a.Kind, a.Content, a.Key, a.Tempo, a.Capo, a.Tuning, a.FileID, a.Track, a.ID, songID))
	if errors.Is(err, song.ErrNotFound) {
		return validation.New(fmt.Sprintf("arrangements.%d.id", pos), validation.Stale)
	}
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM arrangement_pages WHERE arrangement_id = ?`, a.ID); err != nil {
		return err
	}
	return insertPages(ctx, tx, a.ID, a.Pages)
}

func deleteMissingArrangements(ctx context.Context, tx *sql.Tx, s song.Song) error {
	query := `DELETE FROM arrangements WHERE song_id = ?`
	args := []any{s.ID}
	var marks []string
	for _, a := range s.Arrangements {
		if a.ID != 0 {
			marks = append(marks, "?")
			args = append(args, a.ID)
		}
	}
	if len(marks) > 0 {
		query += " AND id NOT IN (" + strings.Join(marks, ",") + ")"
	}
	_, err := tx.ExecContext(ctx, query, args...)
	return err
}

// requireRow reports ErrNotFound if a statement did not affect any row.
func requireRow(res sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return song.ErrNotFound
	}
	return nil
}
