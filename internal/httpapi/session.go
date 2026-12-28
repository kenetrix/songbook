package httpapi

import (
	"errors"
	"net/http"

	"songbook/internal/auth"
)

// Name and attributes of the session cookie depend on how the browser reaches
// the app: encrypted through the proxy or directly in the home network.

func cookieName(secure bool) string {
	if secure {
		return "__Host-songbook" // Makes the browser enforce Secure and Path=/.
	}
	return "songbook"
}

func (s *server) sessionToken(r *http.Request) string {
	cookie, err := r.Cookie(cookieName(s.isHTTPS(r)))
	if err != nil {
		return ""
	}
	return cookie.Value
}

func (s *server) setSessionCookie(w http.ResponseWriter, r *http.Request, token string) {
	s.writeCookie(w, r, cookieName(s.isHTTPS(r)), token, int(auth.SessionLifetime.Seconds()))
}

func (s *server) clearSessionCookie(w http.ResponseWriter, r *http.Request) {
	s.writeCookie(w, r, cookieName(s.isHTTPS(r)), "", -1)
}

func (s *server) writeCookie(w http.ResponseWriter, r *http.Request, name, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: value, Path: "/", MaxAge: maxAge,
		HttpOnly: true, Secure: s.isHTTPS(r), SameSite: http.SameSiteLaxMode,
	})
}

func (s *server) login(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Name     string `json:"name"`
		Password string `json:"password"`
		// Code of the authenticator app, only sent after the server asked for it.
		Code string `json:"code"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	client := s.clientAddr(r)
	user, token, err := s.auth.Login(r.Context(), client, auth.LoginInput(in), r.UserAgent())
	if errors.Is(err, auth.ErrCodeRequired) {
		return err
	}
	if err != nil {
		s.log.Warn("login rejected", "client", client, "reason", err)
		return err
	}
	s.log.Info("login succeeded", "client", client, "user", user.Name)
	s.setSessionCookie(w, r, token)
	return s.writeJSON(w, http.StatusOK, userJSON(user))
}

// getSession returns the logged-in user.
func (s *server) getSession(w http.ResponseWriter, r *http.Request) error {
	return s.writeJSON(w, http.StatusOK, userJSON(currentUser(r)))
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) error {
	if err := s.auth.Logout(r.Context(), s.sessionToken(r)); err != nil {
		return err
	}
	s.clearSessionCookie(w, r)
	w.WriteHeader(http.StatusNoContent)
	return nil
}
