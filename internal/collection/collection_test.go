package collection_test

import (
	"path/filepath"
	"testing"

	"songbook/internal/auth"
	"songbook/internal/collection"
	"songbook/internal/song"
	"songbook/internal/storage"
)

func TestEveryPieceCanBeAddedOnce(t *testing.T) {
	ctx := t.Context()
	db, err := storage.Open(ctx, filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := auth.NewService(storage.NewAuth(db)).SetPassword(ctx, "Boss", "a long test password"); err != nil {
		t.Fatal(err)
	}
	songs := song.NewService(storage.NewSongs(db))
	service, err := collection.NewService(songs)
	if err != nil {
		t.Fatal(err)
	}
	pieces, err := service.List(ctx)
	if err != nil || len(pieces) < 20 {
		t.Fatalf("%d pieces, err=%v", len(pieces), err)
	}
	var ids []string
	for _, p := range pieces {
		if p.Title == "" || p.Artist == "" || p.Note == "" || len(p.Tags) == 0 || p.Added {
			t.Errorf("incomplete piece %+v", p)
		}
		ids = append(ids, p.ID)
	}
	admin := song.Viewer{UserID: 1, Admin: true}
	for range 2 { // The second time there is nothing left to do.
		if err := service.Add(ctx, admin, ids); err != nil {
			t.Fatal(err)
		}
	}
	if err := service.Add(ctx, admin, []string{"unknown"}); err == nil {
		t.Error("unknown piece accepted")
	}
	list, err := songs.List(ctx, admin, song.Filter{})
	if err != nil || len(list) != len(pieces) {
		t.Fatalf("%d songs, err=%v", len(list), err)
	}
	if christmas, _ := songs.List(ctx, admin, song.Filter{Tag: "Weihnachten"}); len(christmas) < 3 {
		t.Errorf("%d songs with the tag", len(christmas))
	}
	pieces, _ = service.List(ctx)
	if !pieces[0].Added {
		t.Error("piece not marked as added")
	}
}
