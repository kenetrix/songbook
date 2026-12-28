package httpapi

import (
	"net/http"
	"time"

	"songbook/internal/auth"
)

// Counterpart in the frontend: web/src/lib/api/account.ts

type sessionJSON struct {
	ID        string    `json:"id"`
	UserAgent string    `json:"userAgent"`
	CreatedAt time.Time `json:"createdAt"`
	// UsedAt is accurate to about a day.
	UsedAt  time.Time `json:"usedAt"`
	Current bool      `json:"current"`
}

func (s *server) changeName(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Name string `json:"name"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	before := currentUser(r)
	user, err := s.auth.ChangeName(r.Context(), before.ID, in.Name)
	if err != nil {
		return err
	}
	s.log.Info("name changed", "user", before.Name, "name", user.Name)
	return s.writeJSON(w, http.StatusOK, userJSON(user))
}

func (s *server) changeProfile(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		DisplayName string     `json:"displayName"`
		Title       auth.Title `json:"title"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	user, err := s.auth.ChangeProfile(r.Context(), currentUser(r), in.DisplayName, in.Title)
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, userJSON(user))
}

func (s *server) changePassword(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Current  string `json:"current"`
		Password string `json:"password"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	user := currentUser(r)
	if err := s.auth.ChangePassword(r.Context(), user.ID, s.sessionToken(r), in.Current, in.Password); err != nil {
		return err
	}
	s.log.Info("password changed", "user", user.Name)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) listSessions(w http.ResponseWriter, r *http.Request) error {
	sessions, current, err := s.auth.Sessions(r.Context(), currentUser(r).ID, s.sessionToken(r))
	if err != nil {
		return err
	}
	out := make([]sessionJSON, 0, len(sessions))
	for _, session := range sessions {
		out = append(out, sessionJSON{
			ID: session.ID(), UserAgent: session.UserAgent, CreatedAt: session.CreatedAt,
			UsedAt: session.RenewedAt, Current: session.ID() == current,
		})
	}
	return s.writeJSON(w, http.StatusOK, out)
}

func (s *server) endSession(w http.ResponseWriter, r *http.Request) error {
	if err := s.auth.EndSession(r.Context(), currentUser(r).ID, r.PathValue("id")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) endOtherSessions(w http.ResponseWriter, r *http.Request) error {
	if err := s.auth.EndOtherSessions(r.Context(), currentUser(r).ID, s.sessionToken(r)); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) proposeSecondFactor(w http.ResponseWriter, r *http.Request) error {
	setup := s.auth.NewSecondFactor(currentUser(r))
	return s.writeJSON(w, http.StatusOK, map[string]string{"secret": setup.Secret, "uri": setup.URI})
}

func (s *server) enableSecondFactor(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Secret   string `json:"secret"`
		Password string `json:"password"`
		Code     string `json:"code"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	user := currentUser(r)
	if err := s.auth.EnableSecondFactor(r.Context(), user.ID, in.Secret, in.Password, in.Code); err != nil {
		return err
	}
	s.log.Info("second factor turned on", "user", user.Name)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) disableSecondFactor(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Password string `json:"password"`
		Code     string `json:"code"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	user := currentUser(r)
	if err := s.auth.DisableSecondFactor(r.Context(), user.ID, in.Password, in.Code); err != nil {
		return err
	}
	s.log.Info("second factor turned off", "user", user.Name)
	w.WriteHeader(http.StatusNoContent)
	return nil
}
