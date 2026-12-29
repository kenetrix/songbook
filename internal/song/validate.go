package song

import (
	"cmp"
	"fmt"
	"regexp"
	"slices"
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
	maxTags      = 20
	maxTag       = 40
)

// tuningPattern matches the pitches of three to ten strings.
var tuningPattern = regexp.MustCompile(`^\d{1,3}( \d{1,3}){2,9}$`)

// normalize trims surrounding whitespace and unifies line endings.
func (s *Song) normalize() {
	s.Title = strings.TrimSpace(s.Title)
	s.Artist = strings.TrimSpace(s.Artist)
	s.Note = strings.TrimSpace(s.Note)
	s.Tags = normalizeTags(s.Tags)
	s.Instruments = s.completeInstruments()
	for i := range s.Arrangements {
		a := &s.Arrangements[i]
		a.Name = strings.TrimSpace(a.Name)
		a.Key = strings.TrimSpace(a.Key)
		a.Content = strings.ReplaceAll(a.Content, "\r\n", "\n")
		if a.Kind != Score && len(s.Instruments) > 0 {
			a.Instrument = s.Instruments[0]
		}
		if a.Instrument != Guitar {
			a.Capo, a.Tuning = 0, ""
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

// completeInstruments adds what tabs and tracks need and puts the guitar first.
// Without a choice the instruments follow from the arrangements.
func (s *Song) completeInstruments() []Instrument {
	chosen := slices.Clone(s.Instruments)
	for _, a := range s.Arrangements {
		switch {
		case a.Kind == Tab:
			chosen = append(chosen, Guitar)
		case a.Kind == Score || len(s.Instruments) == 0:
			chosen = append(chosen, a.Instrument)
		}
	}
	slices.Sort(chosen)
	return slices.Compact(chosen)
}

// normalizeTags drops empty tags and those that differ only in case or spacing.
func normalizeTags(tags []string) []string {
	result := []string{}
	for _, tag := range tags {
		tag = strings.Join(strings.Fields(tag), " ")
		known := slices.ContainsFunc(result, func(other string) bool { return strings.EqualFold(other, tag) })
		if tag != "" && !known {
			result = append(result, tag)
		}
	}
	return result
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
	if len(s.Tags) > maxTags {
		return &validation.Error{Field: "tags", Code: validation.TooLong, Limit: maxTags}
	}
	for _, tag := range s.Tags {
		if err := validation.MaxLength("tag", tag, maxTag); err != nil {
			return err
		}
	}
	for _, name := range s.Instruments {
		if name != Guitar && name != Piano {
			return validation.New("instruments", validation.UnknownValue)
		}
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
	if a.Tuning != "" && !tuningPattern.MatchString(a.Tuning) {
		return validation.New(prefix+"tuning", validation.UnknownValue)
	}
	switch a.Kind {
	case Lyrics, Chords, Tab:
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
