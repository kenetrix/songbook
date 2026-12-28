package httpapi

import (
	"net/http"
	"time"

	"songbook/internal/song"
)

// Counterpart in the frontend: web/src/lib/api/types.ts

type requestJSON struct {
	ID          int64       `json:"id"`
	Title       string      `json:"title"`
	Artist      string      `json:"artist"`
	Status      song.Status `json:"status"`
	ReviewNote  string      `json:"reviewNote"`
	RequestedBy string      `json:"requestedBy"`
	CreatedAt   time.Time   `json:"createdAt"`
}

func (s *server) listRequests(w http.ResponseWriter, r *http.Request) error {
	requests, err := s.songs.Requests(r.Context(), viewer(r))
	if err != nil {
		return err
	}
	out := make([]requestJSON, 0, len(requests))
	for _, q := range requests {
		out = append(out, requestJSON(q))
	}
	return s.writeJSON(w, http.StatusOK, out)
}

func (s *server) createRequest(w http.ResponseWriter, r *http.Request) error {
	var in songInputJSON
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	created, err := s.songs.Request(r.Context(), viewer(r), in.toSong(0))
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusCreated, fromSong(created))
}

func (s *server) withdrawRequest(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	if err := s.songs.WithdrawRequest(r.Context(), viewer(r), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) reviewRequest(w http.ResponseWriter, r *http.Request) error {
	id, err := songID(r)
	if err != nil {
		return err
	}
	var in struct {
		Status song.Status `json:"status"`
		Note   string      `json:"note"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	if err := s.songs.Review(r.Context(), id, in.Status, in.Note); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
