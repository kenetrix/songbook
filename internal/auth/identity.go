package auth

import (
	"cmp"
	"context"
	"crypto/rand"
	"errors"
	"strconv"
	"strings"

	"songbook/internal/validation"
)

// Login with an account at an external provider, see package sso.

var (
	// ErrIdentityUnknown reports an external account that belongs to no user.
	ErrIdentityUnknown = errors.New("no user is linked to this external account")
	// ErrIdentityTaken reports an external account that belongs to another user.
	ErrIdentityTaken = errors.New("this external account is linked to another user")
)

// Identity is an account at an external provider.
type Identity struct {
	// Issuer and Subject together never change and never repeat.
	Issuer, Subject string
	// Name is only a suggestion. It proves nothing, because users may be able
	// to choose it themselves.
	Name string
}

// LoginExternal logs in the user linked to an identity the provider confirmed.
// The provider is responsible for the second factor. If create is set, unknown
// identities get a new member account.
func (s *Service) LoginExternal(ctx context.Context, identity Identity, create bool, userAgent string) (User, string, error) {
	user, err := s.repo.UserByIdentity(ctx, identity)
	if errors.Is(err, ErrUserNotFound) {
		if !create {
			return User{}, "", ErrIdentityUnknown
		}
		user, err = s.createLinkedUser(ctx, identity)
	}
	if err != nil {
		return User{}, "", err
	}
	token, err := s.startSession(ctx, user, userAgent)
	return user, token, err
}

// createLinkedUser never takes over an existing account of the same name.
func (s *Service) createLinkedUser(ctx context.Context, identity Identity) (User, error) {
	const attempts = 50
	base := strings.TrimSpace(cmp.Or(strings.TrimSpace(identity.Name), identity.Subject))
	if runes := []rune(base); len(runes) > maxNameLength-3 { // leaves room for a number
		base = strings.TrimSpace(string(runes[:maxNameLength-3]))
	}
	// Nobody knows this password. An admin can create a link to set one.
	hash, err := s.hash(ctx, rand.Text())
	if err != nil {
		return User{}, err
	}
	name := base
	for i := 2; ; i++ {
		user, err := s.repo.CreateLinkedUser(ctx, User{Name: name, Role: Member, CreatedAt: s.now()}, hash, identity)
		var invalid *validation.Error
		if i > attempts || !errors.As(err, &invalid) || invalid.Code != validation.Taken {
			return user, err
		}
		name = base + " " + strconv.Itoa(i)
	}
}

// ConfirmPassword makes sure that the owner of the account is at the device.
func (s *Service) ConfirmPassword(ctx context.Context, userID int64, password string) error {
	_, err := s.confirmPassword(ctx, userID, password)
	return err
}

// LinkIdentity lets the identity log in as the user. An earlier link is replaced.
func (s *Service) LinkIdentity(ctx context.Context, userID int64, identity Identity) error {
	return s.repo.SetIdentity(ctx, userID, identity)
}

// UnlinkIdentity needs the password, so users cannot lock themselves out.
func (s *Service) UnlinkIdentity(ctx context.Context, userID int64, password string) error {
	if err := s.ConfirmPassword(ctx, userID, password); err != nil {
		return err
	}
	return s.repo.DeleteIdentity(ctx, userID)
}
