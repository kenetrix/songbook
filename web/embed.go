// Package web embeds the built user interface into the program.
package web

import (
	"embed"
	"io/fs"
)

// The dist folder is created by "npm run build".
//
//go:embed all:dist
var dist embed.FS

// Files returns the built user interface.
func Files() fs.FS {
	files, err := fs.Sub(dist, "dist")
	if err != nil {
		panic(err) // Only possible through a programming error.
	}
	return files
}
