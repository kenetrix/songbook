// Package song contains the domain logic for songs and their arrangements.
// It knows nothing about HTTP or SQL.
package song

import (
	"errors"
	"time"
)

// ErrNotFound reports that a song does not exist or is hidden from the viewer.
var ErrNotFound = errors.New("song not found")

// Instrument is the instrument an arrangement is written for.
type Instrument string

const (
	Guitar Instrument = "guitar"
	Piano  Instrument = "piano"
)

// Kind is the type of content of an arrangement.
type Kind string

const (
	// Lyrics is text without chords.
	Lyrics Kind = "lyrics"
	// Chords is lyrics with chords (ChordPro or chord lines above the lyrics).
	Chords Kind = "chords"
	// Tab is a text tablature whose columns must be preserved.
	Tab Kind = "tab"
	// Score shows one track of an uploaded Guitar Pro or MusicXML file.
	Score Kind = "score"
	// Pages shows uploaded images of sheet music.
	Pages Kind = "pages"
)

// Status is the review state of a song.
type Status string

const (
	// Published songs are part of the shared library.
	Published Status = "published"
	// Pending songs were requested by a member and await review.
	Pending Status = "pending"
	// Rejected songs were declined in a review.
	Rejected Status = "rejected"
)

// Viewer is the person on whose behalf songs are read.
type Viewer struct {
	UserID int64
	Admin  bool
}

// Song is a piece of music with its playable arrangements.
type Song struct {
	ID     int64
	Title  string
	Artist string
	Note   string
	// Tags are free keywords, the same for everybody.
	Tags []string
	// Instruments the song can be played on, at least one.
	Instruments []Instrument
	// Favorite applies to the viewer who loaded the song.
	Favorite bool
	Status   Status
	// ReviewNote is the reviewer's message to the requester.
	ReviewNote string
	// RequestedBy is the user who requested the song, 0 if nobody did.
	RequestedBy  int64
	CreatedAt    time.Time
	UpdatedAt    time.Time
	Arrangements []Arrangement
	// PlaySettings of the viewer who loaded the song, by arrangement ID.
	PlaySettings map[int64]PlaySettings
}

// visibleTo reports whether the viewer may open the song. Unpublished songs
// are only visible to admins and the person who requested them.
func (s *Song) visibleTo(v Viewer) bool {
	return s.Status == Published || v.Admin || s.RequestedBy == v.UserID
}

// Arrangement is one playable version of a song.
type Arrangement struct {
	// ID is 0 until the arrangement has been saved.
	ID   int64
	Name string
	// Instrument matters for the kind Score. Everything else is for all
	// instruments of the song and stands here for the first of them.
	Instrument Instrument
	Kind       Kind
	Content    string
	Key        string
	// Tempo in beats per minute, 0 means unspecified.
	Tempo int
	Capo  int
	// Tuning holds the MIDI pitches of the open guitar strings, the lowest first
	// and separated by spaces. Empty for the standard tuning.
	Tuning string
	// FileID and Track (counted from 0) replace Content for the kind Score.
	FileID int64
	Track  int
	// Pages are the IDs of the images that replace Content for the kind Pages.
	Pages []int64
}

// Summary is the short form of a published song for lists.
type Summary struct {
	ID          int64
	Title       string
	Artist      string
	Favorite    bool
	Key         string
	Instruments []Instrument
}

// Request is the short form of a requested song and its review state.
type Request struct {
	ID         int64
	Title      string
	Artist     string
	Status     Status
	ReviewNote string
	// RequestedBy is the name of the requester, empty if the account is gone.
	RequestedBy string
	CreatedAt   time.Time
}

// Filter narrows down a song list. Empty fields do not filter.
type Filter struct {
	Query        string
	Instrument   Instrument
	Tag          string
	FavoriteOnly bool
}
