package storage_test

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	"songbook/internal/auth"
	"songbook/internal/song"
	"songbook/internal/storage"
	"songbook/internal/validation"
)

const user = 1

func newRepo(t *testing.T) *storage.Songs {
	t.Helper()
	db, err := storage.Open(t.Context(), filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	for _, name := range []string{"First", "Second"} { // IDs 1 and 2
		if err := storage.NewAuth(db).CreateUser(t.Context(), auth.User{Name: name, Role: auth.Member}, "hash"); err != nil {
			t.Fatal(err)
		}
	}
	return storage.NewSongs(db)
}

func add(t *testing.T, repo *storage.Songs, title, artist string, instruments ...song.Instrument) int64 {
	t.Helper()
	s := song.Song{Title: title, Artist: artist, Status: song.Published, Instruments: instruments, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	for _, i := range instruments {
		s.Arrangements = append(s.Arrangements, song.Arrangement{Instrument: i, Kind: song.Chords, Key: "Am"})
	}
	id, err := repo.Create(t.Context(), s)
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func TestListFiltersAndSearch(t *testing.T) {
	repo := newRepo(t)
	add(t, repo, "Über den Wolken", "Test Band", song.Guitar)
	favorite := add(t, repo, "Abendlied", "Müller", song.Guitar, song.Piano)
	add(t, repo, "Menuett", "Petzold", song.Piano)
	if err := repo.SetFavorite(t.Context(), user, favorite, true); err != nil {
		t.Fatal(err)
	}

	cases := []struct {
		name   string
		filter song.Filter
		want   []string
	}{
		{"no filter", song.Filter{}, []string{"Über den Wolken", "Abendlied", "Menuett"}},
		{"word prefix", song.Filter{Query: "wolk"}, []string{"Über den Wolken"}},
		{"all words must match", song.Filter{Query: "uber muller"}, nil},
		{"artist without umlaut", song.Filter{Query: "muller"}, []string{"Abendlied"}},
		{"title and artist", song.Filter{Query: "abend mül"}, []string{"Abendlied"}},
		{"piano", song.Filter{Instrument: song.Piano}, []string{"Abendlied", "Menuett"}},
		{"favorites", song.Filter{FavoriteOnly: true}, []string{"Abendlied"}},
		{"punctuation only", song.Filter{Query: "-"}, nil},
		{"FTS syntax is harmless", song.Filter{Query: `wolk" OR *`}, nil},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			songs, err := repo.List(t.Context(), user, c.filter)
			if err != nil {
				t.Fatal(err)
			}
			var got []string
			for _, s := range songs {
				got = append(got, s.Title)
			}
			if len(got) != len(c.want) {
				t.Fatalf("got %q, want %q", got, c.want)
			}
			for i := range got {
				if got[i] != c.want[i] {
					t.Fatalf("got %q, want %q", got, c.want)
				}
			}
		})
	}
}

func TestSearchFollowsChanges(t *testing.T) {
	repo := newRepo(t)
	id := add(t, repo, "Old", "", song.Guitar)
	s, _ := repo.Get(t.Context(), user, id)
	s.Title = "New"
	if err := repo.Update(t.Context(), s); err != nil {
		t.Fatal(err)
	}
	if found, _ := repo.List(t.Context(), user, song.Filter{Query: "old"}); len(found) != 0 {
		t.Fatal("old title still indexed")
	}
	if err := repo.Delete(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	if found, _ := repo.List(t.Context(), user, song.Filter{Query: "new"}); len(found) != 0 {
		t.Fatal("deleted song still indexed")
	}
}

func TestUpdateKeepsReplacesAndProtectsArrangements(t *testing.T) {
	repo := newRepo(t)
	id := add(t, repo, "Song", "", song.Guitar, song.Piano)
	other, _ := repo.Get(t.Context(), user, add(t, repo, "Other", "", song.Guitar))
	s, _ := repo.Get(t.Context(), user, id)

	kept := s.Arrangements[1]
	s.Arrangements = []song.Arrangement{kept, {Name: "New", Instrument: song.Guitar, Kind: song.Tab}}
	if err := repo.Update(t.Context(), s); err != nil {
		t.Fatal(err)
	}
	got, _ := repo.Get(t.Context(), user, id)
	if len(got.Arrangements) != 2 || got.Arrangements[0].ID != kept.ID || got.Arrangements[1].Name != "New" {
		t.Fatalf("unexpected arrangements: %+v", got.Arrangements)
	}

	// An arrangement of another song must not be taken over.
	s.Title = "Must not be saved"
	s.Arrangements = other.Arrangements
	var invalid *validation.Error
	if err := repo.Update(t.Context(), s); !errors.As(err, &invalid) {
		t.Fatalf("foreign arrangement: %v", err)
	}
	if got, _ := repo.Get(t.Context(), user, id); got.Title != "Song" || len(got.Arrangements) != 2 {
		t.Fatalf("transaction not rolled back: %+v", got)
	}
}

func TestFavoritesBelongToOneUser(t *testing.T) {
	repo := newRepo(t)
	id := add(t, repo, "Song", "", song.Guitar)
	for range 2 { // setting twice is fine
		if err := repo.SetFavorite(t.Context(), 1, id, true); err != nil {
			t.Fatal(err)
		}
	}
	first, _ := repo.Get(t.Context(), 1, id)
	second, _ := repo.Get(t.Context(), 2, id)
	if !first.Favorite || second.Favorite {
		t.Fatalf("first=%v second=%v", first.Favorite, second.Favorite)
	}
	if err := repo.SetFavorite(t.Context(), 1, 999, true); !errors.Is(err, song.ErrNotFound) {
		t.Fatalf("unknown song: %v", err)
	}
}
