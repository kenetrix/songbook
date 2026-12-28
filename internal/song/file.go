package song

import (
	"bytes"
	"context"
	"errors"
	"strings"
	"time"

	"songbook/internal/validation"
)

// MaxFileSize is the largest accepted upload in bytes.
const MaxFileSize = 5 << 20

// unusedFileLifetime is how long an upload may wait for its song to be saved.
const unusedFileLifetime = 24 * time.Hour

// ErrFileNotFound reports that a file does not exist or is hidden from the viewer.
var ErrFileNotFound = errors.New("file not found")

// File is an uploaded notation file or an image of a page.
type File struct {
	ID         int64
	Name       string
	Data       []byte
	UploadedBy int64
	CreatedAt  time.Time
}

// FileRepository stores uploaded files.
type FileRepository interface {
	AddFile(ctx context.Context, f File) (int64, error)
	// File returns a file or ErrFileNotFound.
	File(ctx context.Context, id int64) (File, error)
	// FileVisible reports whether the file exists and the viewer may read it:
	// admins read all files, others their own uploads and the files of songs
	// that are published or were requested by them.
	FileVisible(ctx context.Context, v Viewer, id int64) (bool, error)
	// DeleteUnusedFiles deletes files older than the given time that do not
	// belong to any arrangement.
	DeleteUnusedFiles(ctx context.Context, before time.Time) error
}

// Upload stores a file, so arrangements can refer to it afterwards.
func (s *Service) Upload(ctx context.Context, v Viewer, name string, data []byte) (int64, error) {
	name = strings.TrimSpace(name)
	if err := validation.MaxLength("file", name, maxShortText); err != nil {
		return 0, err
	}
	if len(data) > MaxFileSize {
		return 0, &validation.Error{Field: "file", Code: validation.TooLong, Limit: MaxFileSize}
	}
	if !isScore(data) && !isImage(data) {
		return 0, validation.New("file", validation.UnsupportedFile)
	}
	now := s.now()
	if err := s.repo.DeleteUnusedFiles(ctx, now.Add(-unusedFileLifetime)); err != nil {
		return 0, err
	}
	return s.repo.AddFile(ctx, File{Name: name, Data: data, UploadedBy: v.UserID, CreatedAt: now})
}

// File returns an uploaded file if the viewer may read it.
func (s *Service) File(ctx context.Context, v Viewer, id int64) (File, error) {
	visible, err := s.repo.FileVisible(ctx, v, id)
	if err != nil {
		return File{}, err
	}
	if !visible {
		return File{}, ErrFileNotFound
	}
	return s.repo.File(ctx, id)
}

// xmlHead is how far into a MusicXML file its type has to be named.
const xmlHead = 4 << 10

// isScore recognizes Guitar Pro and MusicXML by their beginning. The content
// itself is only interpreted in the browser.
func isScore(data []byte) bool {
	// Version 3 to 5 start with a length byte and a fixed text.
	if len(data) > 1 && bytes.HasPrefix(data[1:], []byte("FICHIER GUITAR PRO")) {
		return true
	}
	for _, signature := range []string{"BCFZ", "BCFS", "PK\x03\x04"} { // .gpx, .gpx, .gp and .mxl
		if bytes.HasPrefix(data, []byte(signature)) {
			return true
		}
	}
	text := bytes.TrimLeft(bytes.TrimPrefix(data, []byte("\ufeff")), " \t\r\n")
	return bytes.HasPrefix(text, []byte("<")) &&
		bytes.Contains(text[:min(len(text), xmlHead)], []byte("<score-partwise"))
}

// isImage recognizes the formats that every browser can show.
func isImage(data []byte) bool {
	return bytes.HasPrefix(data, []byte("\xff\xd8\xff")) || // JPEG
		bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")) ||
		len(data) > 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP"
}
