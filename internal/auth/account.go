package auth

import (
	"context"
	"encoding/hex"
	"slices"
	"strings"

	"songbook/internal/validation"
)

// What users do with their own account.

// ID identifies a session without revealing its token.
func (s Session) ID() string { return hex.EncodeToString(s.TokenHash[:]) }

// Sessions returns the logged-in devices of a user, the last used one first,
// and which of them belongs to the token.
func (s *Service) Sessions(ctx context.Context, userID int64, token string) (sessions []Session, current string, err error) {
	sessions, err = s.repo.Sessions(ctx, userID, s.now())
	return sessions, Session{TokenHash: hashToken(token)}.ID(), err
}

// EndSession logs out one device of the user. Unknown devices are ignored,
// because they are logged out already.
func (s *Service) EndSession(ctx context.Context, userID int64, id string) error {
	raw, err := hex.DecodeString(id)
	if err != nil || len(raw) != len(TokenHash{}) {
		return nil
	}
	return s.repo.DeleteUserSession(ctx, userID, TokenHash(raw))
}

// EndOtherSessions logs out all devices of the user except the one with the token.
func (s *Service) EndOtherSessions(ctx context.Context, userID int64, token string) error {
	return s.repo.DeleteOtherSessions(ctx, userID, hashToken(token))
}

// ChangeName changes the name the user logs in with.
func (s *Service) ChangeName(ctx context.Context, userID int64, name string) (User, error) {
	name, err := cleanName(name)
	if err != nil {
		return User{}, err
	}
	if err := s.repo.SetName(ctx, userID, name); err != nil {
		return User{}, err
	}
	return s.repo.User(ctx, userID)
}

// ChangeProfile changes how others see the user. Both may be empty.
func (s *Service) ChangeProfile(ctx context.Context, user User, displayName string, title Title) (User, error) {
	displayName = strings.TrimSpace(displayName)
	if displayName == user.Name {
		displayName = "" // so that it keeps following the name
	}
	if err := validation.MaxLength("displayName", displayName, maxNameLength); err != nil {
		return User{}, err
	}
	if title != "" && !slices.Contains(titles, title) {
		return User{}, validation.New("userTitle", validation.UnknownValue)
	}
	if err := s.repo.SetProfile(ctx, user.ID, displayName, title); err != nil {
		return User{}, err
	}
	return s.repo.User(ctx, user.ID)
}

// ChangePassword replaces the password and logs out all other devices.
func (s *Service) ChangePassword(ctx context.Context, userID int64, token, current, password string) error {
	if _, err := s.confirmPassword(ctx, userID, current); err != nil {
		return err
	}
	hash, err := s.hash(ctx, password)
	if err != nil {
		return err
	}
	return s.repo.SetPasswordHash(ctx, userID, hash, hashToken(token))
}

// SecondFactorSetup is what an authenticator app needs. Nothing is stored until
// the user proves with a code that the app works.
type SecondFactorSetup struct{ Secret, URI string }

// NewSecondFactor proposes a new secret for the user.
func (s *Service) NewSecondFactor(user User) SecondFactorSetup {
	secret := newTOTPSecret()
	return SecondFactorSetup{Secret: totpEncoding.EncodeToString(secret), URI: totpURI(user.Name, secret)}
}

// EnableSecondFactor turns on the second factor with a proposed secret.
func (s *Service) EnableSecondFactor(ctx context.Context, userID int64, secret, password, code string) error {
	raw, err := totpEncoding.DecodeString(secret)
	if err != nil || len(raw) != totpSecretLength {
		return validation.New("secret", validation.UnknownValue)
	}
	stored, err := s.confirmPassword(ctx, userID, password)
	if err != nil {
		return err
	}
	if stored.TOTPSecret != nil {
		return ErrSecondFactorActive
	}
	step, ok := matchTOTP(raw, code, s.now())
	if !ok {
		return ErrWrongCode
	}
	return s.repo.SetSecondFactor(ctx, userID, raw, step)
}

// DisableSecondFactor turns off the second factor. It needs both factors, so a
// device left unlocked is not enough.
func (s *Service) DisableSecondFactor(ctx context.Context, userID int64, password, code string) error {
	stored, err := s.confirmPassword(ctx, userID, password)
	if err != nil || stored.TOTPSecret == nil {
		return err
	}
	if err := s.checkCode(ctx, userID, stored.TOTPSecret, code); err != nil {
		return err
	}
	return s.repo.SetSecondFactor(ctx, userID, nil, 0)
}

// confirmPassword makes sure that the owner of the account is at the device.
func (s *Service) confirmPassword(ctx context.Context, userID int64, password string) (Secrets, error) {
	stored, err := s.repo.Secrets(ctx, userID)
	if err != nil {
		return Secrets{}, err
	}
	if wait := s.passwords.begin(userID, s.now()); wait > 0 {
		return Secrets{}, &LockedError{RetryAfter: wait}
	}
	ok, err := s.checkPassword(ctx, stored.PasswordHash, password)
	if err != nil {
		return Secrets{}, err
	}
	if !ok {
		return Secrets{}, ErrWrongPassword
	}
	s.passwords.succeed(userID)
	return stored, nil
}

// checkCode checks a code of the authenticator app and uses it up. Guessing is
// limited per user, because attackers who get here know the password already.
func (s *Service) checkCode(ctx context.Context, userID int64, secret []byte, code string) error {
	if wait := s.codes.begin(userID, s.now()); wait > 0 {
		return &LockedError{RetryAfter: wait}
	}
	step, ok := matchTOTP(secret, code, s.now())
	if !ok {
		return ErrWrongCode
	}
	if fresh, err := s.repo.UseCode(ctx, userID, step); err != nil || !fresh {
		if err != nil {
			return err
		}
		return ErrWrongCode
	}
	s.codes.succeed(userID)
	return nil
}
