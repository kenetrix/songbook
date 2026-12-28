package song

import (
	"cmp"
	"slices"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"
)

// newCollator is not safe for concurrent use, hence one per call.
func newCollator() *collate.Collator {
	return collate.New(language.German, collate.IgnoreCase, collate.Numeric)
}

func sortTexts(texts []string) { newCollator().SortStrings(texts) }

// sortByTitle sorts by German rules, so Ü is placed next to U instead of after Z.
func sortByTitle(songs []Summary) {
	c := newCollator()
	slices.SortFunc(songs, func(a, b Summary) int {
		return cmp.Or(
			c.CompareString(a.Title, b.Title),
			c.CompareString(a.Artist, b.Artist),
			cmp.Compare(a.ID, b.ID),
		)
	})
}
