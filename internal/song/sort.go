package song

import (
	"cmp"
	"slices"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"
)

// sortByTitle sorts by German rules, so Ü is placed next to U instead of after Z.
func sortByTitle(songs []Summary) {
	// A Collator is not safe for concurrent use, hence one per call.
	c := collate.New(language.German, collate.IgnoreCase, collate.Numeric)
	slices.SortFunc(songs, func(a, b Summary) int {
		return cmp.Or(
			c.CompareString(a.Title, b.Title),
			c.CompareString(a.Artist, b.Artist),
			cmp.Compare(a.ID, b.ID),
		)
	})
}
