package storage

import (
	"database/sql/driver"
	"strings"

	"golang.org/x/text/unicode/norm"
	"modernc.org/sqlite"
)

// SQLite itself ignores case only for the letters A to Z. The function
// fold_case makes names comparable that contain others, such as umlauts.
func init() {
	sqlite.MustRegisterDeterministicScalarFunction("fold_case", 1,
		func(_ *sqlite.FunctionContext, args []driver.Value) (driver.Value, error) {
			text, _ := args[0].(string)
			// An umlaut may also be stored as a letter followed by its dots.
			return strings.ToLower(norm.NFC.String(text)), nil
		})
}
