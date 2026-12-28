// Package sso logs users in through an OpenID Connect provider such as Pocket ID.
// It finds out who somebody is, package auth decides what that means here.
package sso

import (
	"context"
	"net"
	"net/url"
	"strings"

	"songbook/internal/validation"
)

const (
	maxNameLength  = 40
	maxValueLength = 500
	callbackPath   = "/api/sso/callback"
	startPath      = "/api/sso/start"
)

// Settings connect the app with a provider.
type Settings struct {
	// Name of the provider as shown to users.
	Name     string
	Issuer   string
	ClientID string
	// ClientSecret is empty for public clients. PKCE is used either way.
	ClientSecret string
	// Origin is the address of the app the provider sends users back to.
	Origin string
	// CreateUsers lets unknown users in and makes them members.
	CreateUsers bool
}

// CallbackURL is where the provider sends users after the login.
func (s Settings) CallbackURL() string { return s.Origin + callbackPath }

// StartURL is where a login begins. It lies on Origin, because the cookie set
// there has to be present at the callback.
func (s Settings) StartURL() string { return s.Origin + startPath }

// Repository stores the settings.
type Repository interface {
	// SSOSettings returns ErrDisabled if there are none.
	SSOSettings(ctx context.Context) (Settings, error)
	SaveSSOSettings(ctx context.Context, s Settings) error
	DeleteSSOSettings(ctx context.Context) error
}

func (s *Settings) clean() error {
	for _, f := range []struct {
		field string
		value *string
		limit int
	}{
		{"providerName", &s.Name, maxNameLength},
		{"issuer", &s.Issuer, maxValueLength},
		{"clientId", &s.ClientID, maxValueLength},
		{"origin", &s.Origin, maxValueLength},
	} {
		*f.value = strings.TrimSpace(*f.value)
		if *f.value == "" {
			return validation.New(f.field, validation.Required)
		}
		if err := validation.MaxLength(f.field, *f.value, f.limit); err != nil {
			return err
		}
	}
	s.ClientSecret = strings.TrimSpace(s.ClientSecret)
	if err := validation.MaxLength("clientSecret", s.ClientSecret, maxValueLength); err != nil {
		return err
	}

	issuer, err := url.Parse(s.Issuer)
	if err != nil || issuer.Host == "" || issuer.User != nil || issuer.RawQuery != "" || issuer.Fragment != "" ||
		// Without encryption anybody in between could log in as anybody.
		!(issuer.Scheme == "https" || issuer.Scheme == "http" && isLoopback(issuer.Hostname())) {
		return validation.New("issuer", validation.InvalidURL)
	}
	origin, err := url.Parse(s.Origin)
	if err != nil || origin.Host == "" || origin.Scheme != "https" && origin.Scheme != "http" ||
		s.Origin != origin.Scheme+"://"+origin.Host {
		return validation.New("origin", validation.InvalidURL)
	}
	return nil
}

func isLoopback(host string) bool {
	ip := net.ParseIP(host)
	return host == "localhost" || ip != nil && ip.IsLoopback()
}
