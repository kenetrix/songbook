package song

import (
	"cmp"
	"context"
	"slices"

	"songbook/internal/validation"
)

const (
	maxTranspose   = 11
	maxScrollSpeed = 20
)

// PlaySettings is how one user plays an arrangement. It only affects the
// display, never the stored content.
type PlaySettings struct {
	// Transpose moves the sounding key by semitones, up or down.
	Transpose int
	// Capo replaces the capo of the arrangement, nil keeps it.
	Capo *int
	// ScrollSpeed is a step of the auto-scroll, 0 means not chosen.
	ScrollSpeed int
}

func (p PlaySettings) validate() error {
	if p.Transpose < -maxTranspose || p.Transpose > maxTranspose {
		return &validation.Error{Field: "transpose", Code: validation.OutOfRange, Limit: maxTranspose}
	}
	capo := 0
	if p.Capo != nil {
		capo = *p.Capo
	}
	return cmp.Or(
		validation.Range("capo", capo, maxCapo),
		validation.Range("scrollSpeed", p.ScrollSpeed, maxScrollSpeed),
	)
}

// SavePlaySettings remembers how the viewer plays an arrangement of a song
// they may open.
func (s *Service) SavePlaySettings(ctx context.Context, v Viewer, songID, arrangementID int64, p PlaySettings) error {
	if err := p.validate(); err != nil {
		return err
	}
	found, err := s.Get(ctx, v, songID)
	if err != nil {
		return err
	}
	if !slices.ContainsFunc(found.Arrangements, func(a Arrangement) bool { return a.ID == arrangementID }) {
		return ErrNotFound
	}
	return s.repo.SavePlaySettings(ctx, v.UserID, arrangementID, p)
}
