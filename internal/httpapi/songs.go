package httpapi

import (
	"net/http"
	"strconv"
	"time"

	"songbook/internal/song"
)

// The JSON types are deliberately separate from the domain types, so the domain
// logic can change without breaking the API.
// Counterpart in the frontend: web/src/lib/api/types.ts

type summaryJSON struct {
	ID          int64             `json:"id"`
	Title       string            `json:"title"`
	Artist      string            `json:"artist"`
	Favorite    bool              `json:"favorite"`
	Key         string            `json:"key"`
	Instruments []song.Instrument `json:"instruments"`
}

type arrangementJSON struct {
	ID         int64           `json:"id"`
	Name       string          `json:"name"`
	Instrument song.Instrument `json:"instrument"`
	Kind       song.Kind       `json:"kind"`
	Content    string          `json:"content"`
	Key        string          `json:"key"`
	Tempo      int             `json:"tempo"`
	Capo       int             `json:"capo"`
	Tuning     string          `json:"tuning"`
	FileID     int64           `json:"fileId"`
	Track      int             `json:"track"`
	Pages      []int64         `json:"pages"`
}

type songInputJSON struct {
	Title        string            `json:"title"`
	Artist       string            `json:"artist"`
	Note         string            `json:"note"`
	Tags         []string          `json:"tags"`
	Instruments  []song.Instrument `json:"instruments"`
	Arrangements []arrangementJSON `json:"arrangements"`
}

type songJSON struct {
	ID int64 `json:"id"`
	songInputJSON
	Favorite   bool        `json:"favorite"`
	Status     song.Status `json:"status"`
	ReviewNote string      `json:"reviewNote"`
	CreatedAt  time.Time   `json:"createdAt"`
	UpdatedAt  time.Time   `json:"updatedAt"`
	// PlaySettings of the current user by arrangement ID.
	PlaySettings map[int64]playSettingsJSON `json:"playSettings"`
}

func (in songInputJSON) toSong(id int64) song.Song {
	out := song.Song{ID: id, Title: in.Title, Artist: in.Artist, Note: in.Note, Tags: in.Tags, Instruments: in.Instruments}
	for _, a := range in.Arrangements {
		out.Arrangements = append(out.Arrangements, song.Arrangement(a))
	}
	return out
}

func fromSong(s song.Song) songJSON {
	out := songJSON{
		ID:            s.ID,
		songInputJSON: songInputJSON{Title: s.Title, Artist: s.Artist, Note: s.Note, Tags: s.Tags, Instruments: s.Instruments, Arrangements: []arrangementJSON{}},
		Favorite:      s.Favorite,
		Status:        s.Status,
		ReviewNote:    s.ReviewNote,
		CreatedAt:     s.CreatedAt,
		UpdatedAt:     s.UpdatedAt,
		PlaySettings:  map[int64]playSettingsJSON{},
	}
	for id, p := range s.PlaySettings {
		out.PlaySettings[id] = playSettingsJSON(p)
	}
	for _, a := range s.Arrangements {
		out.Arrangements = append(out.Arrangements, arrangementJSON(a))
	}
	return out
}

func (s *server) listSongs(w http.ResponseWriter, r *http.Request) error {
	q := r.URL.Query()
	songs, err := s.songs.List(r.Context(), viewer(r), song.Filter{
		Query:        q.Get("q"),
		Instrument:   song.Instrument(q.Get("instrument")),
		Tag:          q.Get("tag"),
		FavoriteOnly: q.Get("favorite") == "true",
	})
	if err != nil {
		return err
	}
	out := make([]summaryJSON, 0, len(songs))
	for _, item := range songs {
		out = append(out, summaryJSON(item))
	}
	return s.writeJSON(w, http.StatusOK, out)
}

func (s *server) listTags(w http.ResponseWriter, r *http.Request) error {
	tags, err := s.songs.Tags(r.Context())
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, tags)
}

// listFavorites returns complete songs, so that a device can keep them for use
// without a connection.
func (s *server) listFavorites(w http.ResponseWriter, r *http.Request) error {
	favorites, err := s.songs.Favorites(r.Context(), viewer(r))
	if err != nil {
		return err
	}
	out := make([]songJSON, 0, len(favorites))
	for _, item := range favorites {
		out = append(out, fromSong(item))
	}
	return s.writeJSON(w, http.StatusOK, out)
}

func (s *server) getSong(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	found, err := s.songs.Get(r.Context(), viewer(r), id)
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, fromSong(found))
}

func (s *server) createSong(w http.ResponseWriter, r *http.Request) error {
	var in songInputJSON
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	created, err := s.songs.Create(r.Context(), viewer(r), in.toSong(0))
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusCreated, fromSong(created))
}

func (s *server) updateSong(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	var in songInputJSON
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	updated, err := s.songs.Update(r.Context(), viewer(r), in.toSong(id))
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, fromSong(updated))
}

func (s *server) setFavorite(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	var in struct {
		Favorite bool `json:"favorite"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	if err := s.songs.SetFavorite(r.Context(), viewer(r), id, in.Favorite); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) deleteSong(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	if err := s.songs.Delete(r.Context(), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func songID(r *http.Request) (int64, error) { return pathID(r, song.ErrNotFound) }

// pathID reads the ID from the URL. Anything that is not a number cannot exist.
func pathID(r *http.Request, notFound error) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		return 0, notFound
	}
	return id, nil
}
