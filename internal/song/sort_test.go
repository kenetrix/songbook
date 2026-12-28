package song

import "testing"

func TestSortByTitleUsesGermanRules(t *testing.T) {
	songs := []Summary{{Title: "Zebra"}, {Title: "Über"}, {Title: "Etüde 10"}, {Title: "abend"}, {Title: "Etüde 2"}, {Title: "Unter"}}
	sortByTitle(songs)
	want := []string{"abend", "Etüde 2", "Etüde 10", "Über", "Unter", "Zebra"}
	for i, s := range songs {
		if s.Title != want[i] {
			t.Fatalf("position %d: got %q, want %q", i, s.Title, want[i])
		}
	}
}
