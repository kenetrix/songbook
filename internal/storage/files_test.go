package storage

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	"songbook/internal/song"
)

func TestOnlyOldUnusedFilesAreDeleted(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.ExecContext(ctx,
		`INSERT INTO users (id, name, role, password_hash, created_at) VALUES (1, 'a', 'admin', '', 0)`); err != nil {
		t.Fatal(err)
	}
	songs := NewSongs(db)
	now := time.Now()
	add := func(age time.Duration) int64 {
		id, err := songs.AddFile(ctx, song.File{Name: "f", Data: []byte("x"), UploadedBy: 1, CreatedAt: now.Add(-age)})
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	used, page, unused, recent := add(2*time.Hour), add(2*time.Hour), add(2*time.Hour), add(0)
	if _, err := songs.Create(ctx, song.Song{Title: "s", Status: song.Published, Arrangements: []song.Arrangement{
		{Instrument: song.Guitar, Kind: song.Score, FileID: used},
		{Instrument: song.Piano, Kind: song.Pages, Pages: []int64{page}},
	}}); err != nil {
		t.Fatal(err)
	}
	if err := songs.DeleteUnusedFiles(ctx, now.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	for id, want := range map[int64]error{used: nil, page: nil, unused: song.ErrFileNotFound, recent: nil} {
		if _, err := songs.File(ctx, id); !errors.Is(err, want) {
			t.Errorf("file %d: got %v, want %v", id, err, want)
		}
	}
}
