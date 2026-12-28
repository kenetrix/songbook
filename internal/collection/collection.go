// Package collection offers free songs that come with the program. Admins
// choose which of them to copy into the library.
package collection

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"path"
	"strconv"
	"strings"

	"songbook/internal/song"
	"songbook/internal/validation"
)

// Each piece is a text file with a head of "name: value" lines. Below an empty
// line follow the lyrics with chords, or the head names a MusicXML file.
//
//go:embed songs
var files embed.FS

// Piece is a song of the collection.
type Piece struct {
	ID         string
	Title      string
	Artist     string
	Note       string
	Instrument song.Instrument
	Tags       []string
	// Added reports whether the library already contains it.
	Added bool

	key     string
	tempo   int
	content string
	score   string
}

// Service copies pieces of the collection into the library.
type Service struct {
	songs  *song.Service
	pieces []Piece
}

// NewService reads the collection.
func NewService(songs *song.Service) (*Service, error) {
	names, err := fs.Glob(files, "songs/*.txt")
	if err != nil {
		return nil, err
	}
	s := &Service{songs: songs}
	for _, name := range names {
		text, err := files.ReadFile(name)
		if err != nil {
			return nil, err
		}
		piece, err := parse(strings.TrimSuffix(path.Base(name), ".txt"), string(text))
		if err != nil {
			return nil, fmt.Errorf("%s: %w", name, err)
		}
		s.pieces = append(s.pieces, piece)
	}
	return s, nil
}

func parse(id, text string) (Piece, error) {
	head, content, _ := strings.Cut(strings.ReplaceAll(text, "\r\n", "\n"), "\n\n")
	p := Piece{ID: id, Instrument: song.Guitar, content: strings.TrimSpace(content)}
	for line := range strings.Lines(head) {
		name, value, _ := strings.Cut(strings.TrimSpace(line), ": ")
		switch name {
		case "title":
			p.Title = value
		case "artist":
			p.Artist = value
		case "note":
			p.Note = value
		case "key":
			p.key = value
		case "tags":
			p.Tags = strings.Split(value, ", ")
		case "tempo":
			tempo, err := strconv.Atoi(value)
			if err != nil {
				return Piece{}, err
			}
			p.tempo = tempo
		case "score":
			p.score, p.Instrument = value, song.Piano
		default:
			return Piece{}, fmt.Errorf("unknown line %q", line)
		}
	}
	return p, nil
}

// List returns all pieces.
func (s *Service) List(ctx context.Context) ([]Piece, error) {
	used, err := s.used(ctx)
	if err != nil {
		return nil, err
	}
	result := make([]Piece, len(s.pieces))
	for i, p := range s.pieces {
		p.Added = used[p.ID]
		result[i] = p
	}
	return result, nil
}

// Add copies the named pieces into the library. Those already there are skipped.
func (s *Service) Add(ctx context.Context, v song.Viewer, ids []string) error {
	used, err := s.used(ctx)
	if err != nil {
		return err
	}
	byID := make(map[string]Piece, len(s.pieces))
	for _, p := range s.pieces {
		byID[p.ID] = p
	}
	for _, id := range ids {
		if _, ok := byID[id]; !ok {
			return validation.New("ids", validation.UnknownValue)
		}
	}
	for _, id := range ids {
		if used[id] {
			continue
		}
		if err := s.add(ctx, v, byID[id]); err != nil {
			return fmt.Errorf("add %s: %w", id, err)
		}
		used[id] = true
	}
	return nil
}

func (s *Service) add(ctx context.Context, v song.Viewer, p Piece) error {
	arrangement := song.Arrangement{
		Instrument: p.Instrument, Kind: song.Chords, Content: p.content, Key: p.key, Tempo: p.tempo,
	}
	if p.score != "" {
		data, err := files.ReadFile("songs/" + p.score)
		if err != nil {
			return err
		}
		arrangement.Kind = song.Score
		if arrangement.FileID, err = s.songs.Upload(ctx, v, p.score, data); err != nil {
			return err
		}
	}
	_, err := s.songs.Create(ctx, v, song.Song{
		Title: p.Title, Artist: p.Artist, Note: p.Note, Tags: p.Tags, CollectionID: p.ID,
		Arrangements: []song.Arrangement{arrangement},
	})
	return err
}

func (s *Service) used(ctx context.Context) (map[string]bool, error) {
	ids, err := s.songs.CollectionIDs(ctx)
	if err != nil {
		return nil, err
	}
	used := make(map[string]bool, len(ids))
	for _, id := range ids {
		used[id] = true
	}
	return used, nil
}
