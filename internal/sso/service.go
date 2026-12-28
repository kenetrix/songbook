package sso

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"

	"songbook/internal/auth"
)

const (
	// FlowLifetime is how long users may take to log in at the provider.
	FlowLifetime    = 10 * time.Minute
	providerTimeout = 10 * time.Second
)

var (
	// ErrDisabled reports that no provider is set up.
	ErrDisabled = errors.New("single sign-on is not set up")
	// ErrUnreachable reports that the provider does not answer as expected.
	ErrUnreachable = errors.New("the login provider cannot be reached")
	// ErrFlowInvalid reports a login that took too long or was begun elsewhere.
	ErrFlowInvalid = errors.New("the login has expired or was begun in another browser")
	// ErrRejected reports that the provider did not confirm the login.
	ErrRejected = errors.New("the login provider did not confirm the login")
)

// Service runs logins at the provider.
type Service struct {
	repo   Repository
	client *http.Client
	// key signs flows. It is new after every start, which only affects logins
	// that are under way.
	key []byte
	now func() time.Time

	mu sync.Mutex
	// provider is the last one used, because looking it up takes a request.
	provider *oidc.Provider
	issuer   string
}

// NewService creates the service on top of a repository.
func NewService(repo Repository) *Service {
	key := make([]byte, 32)
	rand.Read(key)
	return &Service{repo: repo, client: &http.Client{Timeout: providerTimeout}, key: key, now: time.Now}
}

// Settings returns ErrDisabled if no provider is set up.
func (s *Service) Settings(ctx context.Context) (Settings, error) { return s.repo.SSOSettings(ctx) }

// Disable turns the login through the provider off. The links between accounts
// stay, so turning it on again restores them.
func (s *Service) Disable(ctx context.Context) error { return s.repo.DeleteSSOSettings(ctx) }

// Save checks that the provider answers and stores the settings. An empty
// secret keeps the stored one as long as the provider stays the same.
func (s *Service) Save(ctx context.Context, in Settings) (Settings, error) {
	if err := in.clean(); err != nil {
		return Settings{}, err
	}
	// The issuer has to match exactly, but nobody knows about the last slash.
	base := strings.TrimRight(in.Issuer, "/")
	in.Issuer = base
	_, err := s.lookUp(ctx, in.Issuer)
	if err != nil {
		in.Issuer = base + "/"
		if _, second := s.lookUp(ctx, in.Issuer); second != nil {
			return Settings{}, err
		}
	}
	if in.ClientSecret == "" {
		stored, err := s.repo.SSOSettings(ctx)
		if err != nil && !errors.Is(err, ErrDisabled) {
			return Settings{}, err
		}
		if stored.Issuer == in.Issuer {
			in.ClientSecret = stored.ClientSecret
		}
	}
	return in, s.repo.SaveSSOSettings(ctx, in)
}

// flow is a login under way. The browser keeps it in a signed cookie.
type flow struct {
	State    string
	Nonce    string
	Verifier string
	// LinkUserID is set if a logged-in user wants to link their account.
	LinkUserID int64
	ExpiresAt  time.Time
}

// Begin starts a login. The browser has to keep the sealed flow and open the
// URL. With a linkUserID the result is meant to be linked to that user.
func (s *Service) Begin(ctx context.Context, linkUserID int64) (url, sealed string, err error) {
	config, _, _, err := s.connect(ctx)
	if err != nil {
		return "", "", err
	}
	f := flow{
		State: rand.Text(), Nonce: rand.Text(), Verifier: oauth2.GenerateVerifier(),
		LinkUserID: linkUserID, ExpiresAt: s.now().Add(FlowLifetime),
	}
	sealed, err = s.seal(f)
	return config.AuthCodeURL(f.State, oidc.Nonce(f.Nonce), oauth2.S256ChallengeOption(f.Verifier)), sealed, err
}

// Result is a login the provider has confirmed.
type Result struct {
	Identity auth.Identity
	// LinkUserID is what Begin was called with.
	LinkUserID int64
	// CreateUser reports whether an unknown identity gets a new account.
	CreateUser bool
}

// LinkUserID returns whom a flow wants to link, or 0 if it is a login or invalid.
func (s *Service) LinkUserID(sealed string) int64 {
	f, _ := s.unseal(sealed)
	return f.LinkUserID
}

// Finish checks what the provider sent the browser back with.
func (s *Service) Finish(ctx context.Context, sealed, state, code string) (Result, error) {
	f, err := s.unseal(sealed)
	if err != nil {
		return Result{}, err
	}
	if subtle.ConstantTimeCompare([]byte(state), []byte(f.State)) != 1 {
		return Result{}, ErrFlowInvalid
	}
	if code == "" {
		return Result{}, ErrRejected // The user cancelled or is not allowed to use the app.
	}
	config, provider, settings, err := s.connect(ctx)
	if err != nil {
		return Result{}, err
	}
	ctx = oidc.ClientContext(ctx, s.client)
	token, err := config.Exchange(ctx, code, oauth2.VerifierOption(f.Verifier))
	if err != nil {
		return Result{}, fmt.Errorf("%w: %w", ErrRejected, err)
	}
	raw, _ := token.Extra("id_token").(string)
	idToken, err := provider.Verifier(&oidc.Config{ClientID: settings.ClientID}).Verify(ctx, raw)
	if err != nil {
		return Result{}, fmt.Errorf("%w: %w", ErrRejected, err)
	}
	if subtle.ConstantTimeCompare([]byte(idToken.Nonce), []byte(f.Nonce)) != 1 || idToken.Subject == "" {
		return Result{}, ErrRejected
	}
	var claims struct {
		Username string `json:"preferred_username"`
		Name     string `json:"name"`
	}
	if err := idToken.Claims(&claims); err != nil {
		return Result{}, fmt.Errorf("%w: %w", ErrRejected, err)
	}
	name := claims.Username
	if name == "" {
		name = claims.Name
	}
	return Result{
		Identity:   auth.Identity{Issuer: idToken.Issuer, Subject: idToken.Subject, Name: name},
		LinkUserID: f.LinkUserID,
		CreateUser: settings.CreateUsers,
	}, nil
}

func (s *Service) connect(ctx context.Context) (*oauth2.Config, *oidc.Provider, Settings, error) {
	settings, err := s.repo.SSOSettings(ctx)
	if err != nil {
		return nil, nil, Settings{}, err
	}
	provider, err := s.lookUp(ctx, settings.Issuer)
	if err != nil {
		return nil, nil, Settings{}, err
	}
	return &oauth2.Config{
		ClientID:     settings.ClientID,
		ClientSecret: settings.ClientSecret,
		Endpoint:     provider.Endpoint(),
		RedirectURL:  settings.CallbackURL(),
		Scopes:       []string{oidc.ScopeOpenID, "profile"},
	}, provider, settings, nil
}

func (s *Service) lookUp(ctx context.Context, issuer string) (*oidc.Provider, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.provider != nil && s.issuer == issuer {
		return s.provider, nil
	}
	provider, err := oidc.NewProvider(oidc.ClientContext(ctx, s.client), issuer)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	s.provider, s.issuer = provider, issuer
	return provider, nil
}

func (s *Service) seal(f flow) (string, error) {
	raw, err := json.Marshal(f)
	if err != nil {
		return "", err
	}
	return encode(raw) + "." + encode(s.sign(raw)), nil
}

func (s *Service) unseal(sealed string) (flow, error) {
	content, signature, _ := strings.Cut(sealed, ".")
	raw, err := base64.RawURLEncoding.DecodeString(content)
	given, signatureErr := base64.RawURLEncoding.DecodeString(signature)
	if err != nil || signatureErr != nil || !hmac.Equal(given, s.sign(raw)) {
		return flow{}, ErrFlowInvalid
	}
	var f flow
	if err := json.Unmarshal(raw, &f); err != nil || !s.now().Before(f.ExpiresAt) {
		return flow{}, ErrFlowInvalid
	}
	return f, nil
}

func (s *Service) sign(raw []byte) []byte {
	mac := hmac.New(sha256.New, s.key)
	mac.Write(raw)
	return mac.Sum(nil)
}

func encode(raw []byte) string { return base64.RawURLEncoding.EncodeToString(raw) }
