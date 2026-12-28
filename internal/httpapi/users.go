package httpapi

import (
	"net/http"
	"strconv"
	"time"

	"songbook/internal/auth"
)

// Counterpart in the frontend: web/src/lib/api/types.ts

type userJSON struct {
	ID           int64      `json:"id"`
	Name         string     `json:"name"`
	DisplayName  string     `json:"displayName"`
	Title        auth.Title `json:"title"`
	Role         auth.Role  `json:"role"`
	CreatedAt    time.Time  `json:"createdAt"`
	SecondFactor bool       `json:"secondFactor"`
	Linked       bool       `json:"linked"`
}

type linkJSON struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expiresAt"`
}

func (s *server) listUsers(w http.ResponseWriter, r *http.Request) error {
	users, err := s.auth.Users(r.Context())
	if err != nil {
		return err
	}
	out := make([]userJSON, 0, len(users))
	for _, u := range users {
		out = append(out, userJSON(u))
	}
	return s.writeJSON(w, http.StatusOK, out)
}

func (s *server) deleteUser(w http.ResponseWriter, r *http.Request) error {
	id, err := userID(r)
	if err != nil {
		return err
	}
	if err := s.auth.DeleteUser(r.Context(), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// removeSecondFactor helps a member who lost their authenticator app.
func (s *server) removeSecondFactor(w http.ResponseWriter, r *http.Request) error {
	id, err := userID(r)
	if err != nil {
		return err
	}
	if err := s.auth.RemoveSecondFactor(r.Context(), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *server) createInvite(w http.ResponseWriter, r *http.Request) error {
	token, expiresAt, err := s.auth.CreateInvite(r.Context())
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusCreated, linkJSON{token, expiresAt})
}

func (s *server) createResetLink(w http.ResponseWriter, r *http.Request) error {
	id, err := userID(r)
	if err != nil {
		return err
	}
	token, expiresAt, err := s.auth.CreateResetLink(r.Context(), id)
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusCreated, linkJSON{token, expiresAt})
}

// inspectInvite tells the invite page whether the link creates an account or
// resets the password of an existing one. The token travels in the body to
// keep it out of access logs.
func (s *server) inspectInvite(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Token string `json:"token"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	invite, err := s.auth.Invite(r.Context(), in.Token)
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, map[string]string{"userName": invite.UserName})
}

func (s *server) acceptInvite(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Token    string `json:"token"`
		Name     string `json:"name"`
		Password string `json:"password"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	user, token, err := s.auth.AcceptInvite(r.Context(), in.Token, in.Name, in.Password, r.UserAgent())
	if err != nil {
		return err
	}
	if token == "" {
		return auth.ErrNoSession // The password is set, logging in needs the second factor.
	}
	s.setSessionCookie(w, r, token)
	return s.writeJSON(w, http.StatusOK, userJSON(user))
}

func userID(r *http.Request) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		return 0, auth.ErrUserNotFound
	}
	return id, nil
}
