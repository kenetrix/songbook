package httpapi

import (
	"io/fs"
	"net/http"
	"strings"
)

// frontend serves the built user interface. Files below assets/ carry a hash in
// their name and may therefore be cached forever.
func frontend(files fs.FS) http.Handler {
	fileServer := http.FileServerFS(files)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		fileServer.ServeHTTP(w, r)
	})
}
