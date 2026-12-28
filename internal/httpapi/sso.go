package httpapi

import (
	"errors"
	"net/http"
	"net/url"

	"songbook/internal/sso"
)

// Counterpart in the frontend: web/src/lib/api/sso.ts

func flowCookieName(secure bool) string {
	if secure {
		return "__Host-songbook-sso"
	}
	return "songbook-sso"
}

func (s *server) writeFlowCookie(w http.ResponseWriter, r *http.Request, value string, maxAge int) {
	s.writeCookie(w, r, flowCookieName(s.isHTTPS(r)), value, maxAge)
}

// getSSO tells the login page whether to offer the provider.
func (s *server) getSSO(w http.ResponseWriter, r *http.Request) error {
	settings, err := s.sso.Settings(r.Context())
	if errors.Is(err, sso.ErrDisabled) {
		return s.writeJSON(w, http.StatusOK, map[string]any{"enabled": false})
	}
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, map[string]any{
		"enabled": true, "name": settings.Name, "origin": settings.Origin, "startUrl": settings.StartURL()})
}

// startSSO sends the browser to the provider. It is opened as a page, so errors
// lead back to the app instead of being returned as JSON.
func (s *server) startSSO(w http.ResponseWriter, r *http.Request) {
	target, flow, err := s.sso.Begin(r.Context(), 0)
	if err != nil {
		s.failSSO(w, r, "", err)
		return
	}
	s.writeFlowCookie(w, r, flow, int(sso.FlowLifetime.Seconds()))
	redirect(w, r, target)
}

// finishSSO is where the provider sends the browser back to.
func (s *server) finishSSO(w http.ResponseWriter, r *http.Request) {
	var flow string
	if cookie, err := r.Cookie(flowCookieName(s.isHTTPS(r))); err == nil {
		flow = cookie.Value
	}
	s.writeFlowCookie(w, r, "", -1)

	page := ""
	if s.sso.LinkUserID(flow) != 0 {
		page = "#/account/security"
	}
	query := r.URL.Query()
	result, err := s.sso.Finish(r.Context(), flow, query.Get("state"), query.Get("code"))
	if err == nil {
		if result.LinkUserID != 0 {
			err = s.linkIdentity(r, result)
		} else {
			err = s.loginExternal(w, r, result)
		}
	}
	if err != nil {
		s.failSSO(w, r, page, err)
		return
	}
	redirect(w, r, "/"+page)
}

func (s *server) loginExternal(w http.ResponseWriter, r *http.Request, result sso.Result) error {
	user, token, err := s.auth.LoginExternal(r.Context(), result.Identity, result.CreateUser, r.UserAgent())
	if err != nil {
		return err
	}
	s.log.Info("login through provider succeeded", "client", s.clientAddr(r), "user", user.Name)
	s.setSessionCookie(w, r, token)
	return nil
}

func (s *server) linkIdentity(r *http.Request, result sso.Result) error {
	// Somebody else may have logged in on this device in the meantime.
	user, _, err := s.auth.Authenticate(r.Context(), s.sessionToken(r))
	if err != nil {
		return err
	}
	if user.ID != result.LinkUserID {
		return sso.ErrFlowInvalid
	}
	if err := s.auth.LinkIdentity(r.Context(), user.ID, result.Identity); err != nil {
		return err
	}
	s.log.Info("login through provider linked", "user", user.Name)
	return nil
}

// failSSO returns to the app, which translates the error code.
func (s *server) failSSO(w http.ResponseWriter, r *http.Request, page string, err error) {
	s.log.Warn("login through provider failed", "client", s.clientAddr(r), "reason", err)
	_, body := describeError(err)
	redirect(w, r, "/?sso_error="+url.QueryEscape(body.Code)+page)
}

func redirect(w http.ResponseWriter, r *http.Request, target string) {
	w.Header().Set("Cache-Control", "no-store")
	http.Redirect(w, r, target, http.StatusSeeOther)
}

// beginLink starts linking the user's account and returns the address to open.
func (s *server) beginLink(w http.ResponseWriter, r *http.Request) error {
	password, err := readPassword(w, r)
	if err != nil {
		return err
	}
	user := currentUser(r)
	if err := s.auth.ConfirmPassword(r.Context(), user.ID, password); err != nil {
		return err
	}
	target, flow, err := s.sso.Begin(r.Context(), user.ID)
	if err != nil {
		return err
	}
	s.writeFlowCookie(w, r, flow, int(sso.FlowLifetime.Seconds()))
	return s.writeJSON(w, http.StatusOK, map[string]string{"url": target})
}

func (s *server) unlink(w http.ResponseWriter, r *http.Request) error {
	password, err := readPassword(w, r)
	if err != nil {
		return err
	}
	user := currentUser(r)
	if err := s.auth.UnlinkIdentity(r.Context(), user.ID, password); err != nil {
		return err
	}
	s.log.Info("login through provider unlinked", "user", user.Name)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func readPassword(w http.ResponseWriter, r *http.Request) (string, error) {
	var in struct {
		Password string `json:"password"`
	}
	err := readJSON(w, r, &in)
	return in.Password, err
}

type ssoSettingsJSON struct {
	Name        string `json:"name"`
	Issuer      string `json:"issuer"`
	ClientID    string `json:"clientId"`
	Origin      string `json:"origin"`
	CreateUsers bool   `json:"createUsers"`
	// HasSecret stands in for the secret, which never leaves the server.
	HasSecret bool `json:"hasSecret"`
}

func toSSOSettingsJSON(s sso.Settings) ssoSettingsJSON {
	return ssoSettingsJSON{Name: s.Name, Issuer: s.Issuer, ClientID: s.ClientID, Origin: s.Origin,
		CreateUsers: s.CreateUsers, HasSecret: s.ClientSecret != ""}
}

// getSSOSettings returns null if no provider is set up.
func (s *server) getSSOSettings(w http.ResponseWriter, r *http.Request) error {
	settings, err := s.sso.Settings(r.Context())
	if errors.Is(err, sso.ErrDisabled) {
		return s.writeJSON(w, http.StatusOK, nil)
	}
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, toSSOSettingsJSON(settings))
}

func (s *server) saveSSOSettings(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Name         string `json:"name"`
		Issuer       string `json:"issuer"`
		ClientID     string `json:"clientId"`
		ClientSecret string `json:"clientSecret"`
		Origin       string `json:"origin"`
		CreateUsers  bool   `json:"createUsers"`
	}
	if err := readJSON(w, r, &in); err != nil {
		return err
	}
	settings, err := s.sso.Save(r.Context(), sso.Settings(in))
	if err != nil {
		if errors.Is(err, sso.ErrUnreachable) {
			s.log.Warn("login provider not usable", "reason", err)
		}
		return err
	}
	s.log.Info("login provider saved", "user", currentUser(r).Name, "issuer", settings.Issuer)
	return s.writeJSON(w, http.StatusOK, toSSOSettingsJSON(settings))
}

func (s *server) deleteSSOSettings(w http.ResponseWriter, r *http.Request) error {
	if err := s.sso.Disable(r.Context()); err != nil {
		return err
	}
	s.log.Info("login provider turned off", "user", currentUser(r).Name)
	w.WriteHeader(http.StatusNoContent)
	return nil
}
