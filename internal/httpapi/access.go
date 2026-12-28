package httpapi

import (
	"context"
	"errors"
	"net/http"

	"songbook/internal/auth"
	"songbook/internal/song"
)

var errForbidden = errors.New("admin role required")

type userKey struct{}

// currentUser returns the logged-in user. It must only be called in handlers
// behind requireSession.
func currentUser(r *http.Request) auth.User { return r.Context().Value(userKey{}).(auth.User) }

func viewer(r *http.Request) song.Viewer {
	user := currentUser(r)
	return song.Viewer{UserID: user.ID, Admin: user.Role == auth.Admin}
}

// requireSession only lets logged-in devices through.
func (s *server) requireSession(next http.Handler) http.Handler {
	return s.handle(func(w http.ResponseWriter, r *http.Request) error {
		token := s.sessionToken(r)
		if token == "" {
			return auth.ErrNoSession
		}
		user, renewed, err := s.auth.Authenticate(r.Context(), token)
		if errors.Is(err, auth.ErrNoSession) {
			s.clearSessionCookie(w, r)
		}
		if err != nil {
			return err
		}
		if renewed {
			s.setSessionCookie(w, r, token)
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userKey{}, user)))
		return nil
	})
}

// adminOnly wraps a handler that is reserved for admins.
func (s *server) adminOnly(fn handlerFunc) http.HandlerFunc {
	return s.handle(func(w http.ResponseWriter, r *http.Request) error {
		if currentUser(r).Role != auth.Admin {
			return errForbidden
		}
		return fn(w, r)
	})
}
