package httpapi

import (
	"net/http"
	"strconv"

	"songbook/internal/song"
)

type playSettingsJSON struct {
	Transpose   int  `json:"transpose"`
	Capo        *int `json:"capo"`
	ScrollSpeed int  `json:"scrollSpeed"`
}

func (s *server) savePlaySettings(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	arrangementID, err := strconv.ParseInt(r.PathValue("arrangement"), 10, 64)
	if err != nil {
		return song.ErrNotFound
	}
	var in playSettingsJSON
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	if err := s.songs.SavePlaySettings(r.Context(), viewer(r), id, arrangementID, song.PlaySettings(in)); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
