package httpapi

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"songbook/internal/song"
)

// multipartOverhead leaves room for the form around the largest allowed file.
const multipartOverhead = 64 << 10

// uploadFile accepts a form with the field "file". A form keeps the file name
// out of the URL and thereby out of proxy logs.
func (s *server) uploadFile(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, song.MaxFileSize+multipartOverhead)
	file, header, err := r.FormFile("file")
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return err
		}
		return errBadRequest
	}
	defer r.MultipartForm.RemoveAll()
	defer file.Close()
	data, err := io.ReadAll(file)
	if err != nil {
		return err
	}
	id, err := s.songs.Upload(r.Context(), viewer(r), header.Filename, data)
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

// fileType names only the type of images. Browsers must not interpret anything
// else that users have uploaded.
func fileType(data []byte) string {
	if detected := http.DetectContentType(data); strings.HasPrefix(detected, "image/") {
		return detected
	}
	return "application/octet-stream"
}

func (s *server) getFile(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r, song.ErrFileNotFound)
	if err != nil {
		return err
	}
	file, err := s.songs.File(r.Context(), viewer(r), id)
	if err != nil {
		return err
	}
	h := w.Header()
	h.Set("Content-Type", fileType(file.Data))
	h.Set("Content-Disposition", "attachment")
	// The content of an ID never changes, but the permission to read it may.
	// So browsers keep the file and ask every time whether they may use it.
	h.Set("Cache-Control", "private, no-cache")
	h.Set("ETag", fmt.Sprintf(`"%d"`, id))
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(file.Data))
	return nil
}
