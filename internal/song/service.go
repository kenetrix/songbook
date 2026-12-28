package song

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"songbook/internal/validation"
)

// Repository stores songs. All methods report missing songs as ErrNotFound.
type Repository interface {
	FileRepository

	// List returns matching published songs in any order.
	List(ctx context.Context, userID int64, f Filter) ([]Summary, error)
	// Tags returns the tags of all published songs in any order.
	Tags(ctx context.Context) ([]string, error)
	// CollectionIDs returns the pieces of the free collection that are in use.
	CollectionIDs(ctx context.Context) ([]string, error)
	// Get returns a song in any state, with the favorite flag and the play
	// settings of the given user.
	Get(ctx context.Context, userID, id int64) (Song, error)
	// Create stores the song with its arrangements and returns the new ID.
	Create(ctx context.Context, s Song) (int64, error)
	// Update replaces the content of the song. Arrangements with a known ID keep
	// it, those no longer listed are deleted. The review state and the
	// collection ID are untouched.
	Update(ctx context.Context, s Song) error
	SetFavorite(ctx context.Context, userID, id int64, favorite bool) error
	SavePlaySettings(ctx context.Context, userID, arrangementID int64, p PlaySettings) error
	Delete(ctx context.Context, id int64) error

	// PendingRequests returns all requests awaiting review, oldest first.
	PendingRequests(ctx context.Context) ([]Request, error)
	// RequestsBy returns everything a user has requested, newest first.
	RequestsBy(ctx context.Context, userID int64) ([]Request, error)
	// Review changes the state of a song that is not published yet.
	Review(ctx context.Context, id int64, status Status, note string, at time.Time) error
	// DeleteRequest deletes an unpublished song requested by the user.
	DeleteRequest(ctx context.Context, userID, id int64) error
}

// Service bundles the use cases for songs. Methods that change the library
// (Create, Update, Delete, Review) are reserved for admins; the HTTP layer
// enforces this per route.
type Service struct {
	repo Repository
	now  func() time.Time
}

// NewService creates the service on top of a repository.
func NewService(repo Repository) *Service {
	return &Service{repo: repo, now: time.Now}
}

// List returns the published songs matching the filter in alphabetical order.
func (s *Service) List(ctx context.Context, v Viewer, f Filter) ([]Summary, error) {
	f.Query = strings.TrimSpace(f.Query)
	songs, err := s.repo.List(ctx, v.UserID, f)
	if err != nil {
		return nil, err
	}
	sortByTitle(songs)
	return songs, nil
}

// Tags returns the tags of the library in alphabetical order.
func (s *Service) Tags(ctx context.Context) ([]string, error) {
	tags, err := s.repo.Tags(ctx)
	if err != nil {
		return nil, err
	}
	sortTexts(tags)
	return tags, nil
}

// CollectionIDs returns the pieces of the free collection that are in use.
func (s *Service) CollectionIDs(ctx context.Context) ([]string, error) {
	return s.repo.CollectionIDs(ctx)
}

// Favorites returns the complete favorites of the viewer in alphabetical order.
func (s *Service) Favorites(ctx context.Context, v Viewer) ([]Song, error) {
	list, err := s.List(ctx, v, Filter{FavoriteOnly: true})
	if err != nil {
		return nil, err
	}
	songs := make([]Song, 0, len(list))
	for _, item := range list {
		found, err := s.Get(ctx, v, item.ID)
		if errors.Is(err, ErrNotFound) {
			continue // Deleted since the list was read.
		}
		if err != nil {
			return nil, err
		}
		songs = append(songs, found)
	}
	return songs, nil
}

// Get returns a song with all its arrangements.
func (s *Service) Get(ctx context.Context, v Viewer, id int64) (Song, error) {
	found, err := s.repo.Get(ctx, v.UserID, id)
	if err != nil {
		return Song{}, err
	}
	if !found.visibleTo(v) {
		return Song{}, ErrNotFound
	}
	return found, nil
}

// Create validates a new song and publishes it right away.
func (s *Service) Create(ctx context.Context, v Viewer, in Song) (Song, error) {
	in.Status = Published
	in.RequestedBy = 0
	return s.create(ctx, v, in)
}

// Request validates a new song and submits it for review.
func (s *Service) Request(ctx context.Context, v Viewer, in Song) (Song, error) {
	in.Status = Pending
	in.RequestedBy = v.UserID
	return s.create(ctx, v, in)
}

// check normalizes and validates the input. Files must be visible to the
// viewer, otherwise a request could reveal the files of somebody else.
func (s *Service) check(ctx context.Context, v Viewer, in *Song) error {
	in.normalize()
	if err := in.validate(); err != nil {
		return err
	}
	for i, a := range in.Arrangements {
		files := a.Pages
		if a.FileID != 0 {
			files = []int64{a.FileID}
		}
		for _, id := range files {
			visible, err := s.repo.FileVisible(ctx, v, id)
			if err != nil {
				return err
			}
			if !visible {
				return validation.New(fmt.Sprintf("arrangements.%d.file", i), validation.Stale)
			}
		}
	}
	return nil
}

func (s *Service) create(ctx context.Context, v Viewer, in Song) (Song, error) {
	if err := s.check(ctx, v, &in); err != nil {
		return Song{}, err
	}
	for i := range in.Arrangements {
		in.Arrangements[i].ID = 0
	}
	in.CreatedAt = s.now()
	in.UpdatedAt = in.CreatedAt
	id, err := s.repo.Create(ctx, in)
	if err != nil {
		return Song{}, err
	}
	return s.repo.Get(ctx, v.UserID, id)
}

// Update validates and replaces the content of an existing song.
func (s *Service) Update(ctx context.Context, v Viewer, in Song) (Song, error) {
	if err := s.check(ctx, v, &in); err != nil {
		return Song{}, err
	}
	in.UpdatedAt = s.now()
	if err := s.repo.Update(ctx, in); err != nil {
		return Song{}, err
	}
	return s.repo.Get(ctx, v.UserID, in.ID)
}

// Delete removes a song with all its arrangements.
func (s *Service) Delete(ctx context.Context, id int64) error {
	return s.repo.Delete(ctx, id)
}

// SetFavorite sets or clears the viewer's favorite flag of a published song.
func (s *Service) SetFavorite(ctx context.Context, v Viewer, id int64, favorite bool) error {
	return s.repo.SetFavorite(ctx, v.UserID, id, favorite)
}

// Requests returns what concerns the viewer: admins see all requests awaiting
// review, members see everything they have requested themselves.
func (s *Service) Requests(ctx context.Context, v Viewer) ([]Request, error) {
	if v.Admin {
		return s.repo.PendingRequests(ctx)
	}
	return s.repo.RequestsBy(ctx, v.UserID)
}

// Review publishes or rejects a requested song.
func (s *Service) Review(ctx context.Context, id int64, status Status, note string) error {
	if status != Published && status != Rejected {
		return validation.New("status", validation.UnknownValue)
	}
	note = strings.TrimSpace(note)
	if err := validation.MaxLength("reviewNote", note, maxNote); err != nil {
		return err
	}
	return s.repo.Review(ctx, id, status, note, s.now())
}

// WithdrawRequest deletes a request of the viewer that is not published yet.
func (s *Service) WithdrawRequest(ctx context.Context, v Viewer, id int64) error {
	return s.repo.DeleteRequest(ctx, v.UserID, id)
}
