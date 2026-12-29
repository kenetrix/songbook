package storage

import (
	"database/sql"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"songbook/internal/song"
)

// The single account of version 1 must survive as admin with its favorites.
func TestMigrationFromSingleAccount(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "test.db")
	old, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	script, err := migrations.ReadFile("migrations/0001_initial.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, statement := range []string{
		string(script),
		`PRAGMA user_version = 1`,
		`INSERT INTO credentials (id, password_hash) VALUES (1, 'old hash')`,
		`INSERT INTO songs (id, title, favorite, created_at, updated_at) VALUES (1, 'Liked', 1, 0, 0), (2, 'Other', 0, 0, 0)`,
		`INSERT INTO arrangements (song_id, position, instrument, kind, content) VALUES (1, 0, 'guitar', 'chords', '[Am]La')`,
	} {
		if _, err := old.ExecContext(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	old.Close()

	db, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	user, hash, err := NewAuth(db).UserByName(ctx, "admin")
	if err != nil || hash.PasswordHash != "old hash" || user.Role != "admin" {
		t.Fatalf("user=%+v hash=%q err=%v", user, hash, err)
	}
	songs := NewSongs(db)
	liked, err := songs.Get(ctx, user.ID, 1)
	if err != nil || !liked.Favorite || liked.Status != "published" || len(liked.Arrangements) != 1 ||
		!slices.Equal(liked.Instruments, []song.Instrument{song.Guitar}) {
		t.Fatalf("song=%+v err=%v", liked, err)
	}
	if other, _ := songs.Get(ctx, user.ID, 2); other.Favorite {
		t.Fatal("song became a favorite")
	}
	if _, err := os.Stat(path + ".v1.bak"); err != nil {
		t.Fatalf("no backup: %v", err)
	}
}
