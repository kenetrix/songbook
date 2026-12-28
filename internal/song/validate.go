package song

import (
	"cmp"
	"fmt"
	"strings"

	"songbook/internal/validation"
)

const (
	maxShortText = 200
	maxNote      = 5_000
	maxContent   = 200_000
	maxTempo     = 400
	maxCapo      = 12
	maxTrack     = 255
	maxPages     = 50
)

// normalize trims surrounding whitespace and unifies line endings.
func (s *Song) normalize() {
	s.Title = strings.TrimSpace(s.Title)
	s.Artist = strings.TrimSpace(s.Artist)
	s.Note = strings.TrimSpace(s.Note)
	for i := range s.Arrangements {
		a := &s.Arrangements[i]
		a.Name = strings.TrimSpace(a.Name)
		a.Key = strings.TrimSpace(a.Key)
		a.Content = strings.ReplaceAll(a.Content, "\r\n", "\n")
		if a.Instrument != Guitar {
			a.Capo = 0
		}
		// Only one source of the music is kept.
		if a.Kind == Score || a.Kind == Pages {
			a.Content = ""
		}
		if a.Kind != Score {
			a.FileID, a.Track = 0, 0
		}
		if a.Kind != Pages {
			a.Pages = nil
		}
	}
}

func (s *Song) validate() error {
	if s.Title == "" {
		return validation.New("title", validation.Required)
	}
	if len(s.Arrangements) == 0 {
		return validation.New("arrangements", validation.Required)
	}
	if err := cmp.Or(
		validation.MaxLength("title", s.Title, maxShortText),
		validation.MaxLength("artist", s.Artist, maxShortText),
		validation.MaxLength("note", s.Note, maxNote),
	); err != nil {
		return err
	}
	for i := range s.Arrangements {
		if err := s.Arrangements[i].validate(fmt.Sprintf("arrangements.%d.", i)); err != nil {
			return err
		}
	}
	return nil
}

func (a *Arrangement) validate(prefix string) error {
	if a.Instrument != Guitar && a.Instrument != Piano {
		return validation.New(prefix+"instrument", validation.UnknownValue)
	}
	switch a.Kind {
	case Chords, Tab:
	case Pages:
		if len(a.Pages) == 0 {
			return validation.New(prefix+"pages", validation.Required)
		}
		if len(a.Pages) > maxPages {
			return &validation.Error{Field: prefix + "pages", Code: validation.TooLong, Limit: maxPages}
		}
	case Score:
		if a.FileID == 0 {
			return validation.New(prefix+"fileId", validation.Required)
		}
	default:
		return validation.New(prefix+"kind", validation.UnknownValue)
	}
	return cmp.Or(
		validation.MaxLength(prefix+"name", a.Name, maxShortText),
		validation.MaxLength(prefix+"key", a.Key, maxShortText),
		validation.MaxLength(prefix+"content", a.Content, maxContent),
		validation.Range(prefix+"tempo", a.Tempo, maxTempo),
		validation.Range(prefix+"capo", a.Capo, maxCapo),
		validation.Range(prefix+"track", a.Track, maxTrack),
	)
}
