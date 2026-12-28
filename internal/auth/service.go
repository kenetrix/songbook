// Package auth handles users, login, sessions, invites and protection against
// password guessing.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"net/netip"
	"runtime/debug"
	"strings"
	"sync"
	"time"
)

const (
	// SessionLifetime is how long a device stays logged in.
	SessionLifetime = 90 * 24 * time.Hour
	// renewInterval limits how often a used session is extended.
	renewInterval  = 24 * time.Hour
	inviteLifetime = 7 * 24 * time.Hour
	resetLifetime  = 24 * time.Hour
	maxUserAgent   = 300
)

var (
	// ErrWrongCredentials reports an unknown name or a wrong password.
	ErrWrongCredentials = errors.New("wrong name or password")
	// ErrCodeRequired reports a correct password that needs a code as well.
	ErrCodeRequired = errors.New("code of the authenticator app required")
	// ErrWrongCode reports a wrong, expired or used code.
	ErrWrongCode = errors.New("wrong code")
	// ErrWrongPassword reports that a logged-in user did not confirm their password.
	ErrWrongPassword = errors.New("wrong password")
	// ErrSecondFactorActive reports that the second factor is turned on already.
	ErrSecondFactorActive = errors.New("second factor is already active")
	// ErrNotConfigured reports that no account exists yet.
	ErrNotConfigured = errors.New("no account set up yet")
	// ErrNoSession reports a missing or expired session.
	ErrNoSession = errors.New("not logged in")
	// ErrUserNotFound reports that a user does not exist.
	ErrUserNotFound = errors.New("user not found")
	// ErrAdminProtected reports an attempt to delete an admin account or to
	// change its login. Admins do that in their account or on the server.
	ErrAdminProtected = errors.New("admin accounts are protected")
	// ErrInviteInvalid reports an unknown, used or expired invite.
	ErrInviteInvalid = errors.New("invite is invalid or expired")
)

// LockedError reports that login attempts are currently blocked.
type LockedError struct{ RetryAfter time.Duration }

func (e *LockedError) Error() string { return "too many failed attempts" }

// TokenHash is the hash of a session or invite token. Only the hash is stored.
type TokenHash [sha256.Size]byte

// Session is a logged-in device.
type Session struct {
	TokenHash TokenHash
	User      User
	UserAgent string
	CreatedAt time.Time
	RenewedAt time.Time
	ExpiresAt time.Time
}

// Repository stores users, sessions and invites.
type Repository interface {
	HasUsers(ctx context.Context) (bool, error)
	// UserByName returns ErrUserNotFound if the user does not exist.
	UserByName(ctx context.Context, name string) (User, Secrets, error)
	// Secrets returns ErrUserNotFound if the user does not exist.
	Secrets(ctx context.Context, userID int64) (Secrets, error)
	// User returns ErrUserNotFound if the user does not exist.
	User(ctx context.Context, id int64) (User, error)
	// Users returns all users ordered by name.
	Users(ctx context.Context) ([]User, error)
	CreateUser(ctx context.Context, u User, passwordHash string) error
	// SetName returns a validation error if another user has the name.
	SetName(ctx context.Context, userID int64, name string) error
	SetProfile(ctx context.Context, userID int64, displayName string, title Title) error
	// SetPasswordHash replaces the hash and ends all sessions of the user except keep.
	SetPasswordHash(ctx context.Context, userID int64, hash string, keep TokenHash) error
	// SetSecondFactor stores the secret and the step of the code that confirmed
	// it. A nil secret turns the second factor off.
	SetSecondFactor(ctx context.Context, userID int64, secret []byte, step int64) error
	// UseCode reports whether the step is newer than all used before and remembers it.
	UseCode(ctx context.Context, userID int64, step int64) (fresh bool, err error)
	DeleteUser(ctx context.Context, id int64) error

	// UserByIdentity returns ErrUserNotFound if no user is linked to the identity.
	UserByIdentity(ctx context.Context, identity Identity) (User, error)
	CreateLinkedUser(ctx context.Context, u User, passwordHash string, identity Identity) (User, error)
	// SetIdentity returns ErrIdentityTaken if another user is linked to the identity.
	SetIdentity(ctx context.Context, userID int64, identity Identity) error
	DeleteIdentity(ctx context.Context, userID int64) error

	CreateInvite(ctx context.Context, i Invite) error
	// Invite returns ErrInviteInvalid if the invite does not exist.
	Invite(ctx context.Context, token TokenHash) (Invite, error)
	// AcceptInvite uses up the invite and creates the account or, for a reset
	// link, replaces the password and ends the user's sessions. It returns
	// ErrInviteInvalid if the invite was used in the meantime.
	AcceptInvite(ctx context.Context, i Invite, newUser User, passwordHash string) (User, error)

	CreateSession(ctx context.Context, s Session) error
	// Session returns ErrNoSession if the session does not exist.
	Session(ctx context.Context, token TokenHash) (Session, error)
	// Sessions returns the valid sessions of a user, the last renewed one first.
	Sessions(ctx context.Context, userID int64, now time.Time) ([]Session, error)
	RenewSession(ctx context.Context, token TokenHash, renewedAt, expiresAt time.Time) error
	DeleteSession(ctx context.Context, token TokenHash) error
	DeleteUserSession(ctx context.Context, userID int64, token TokenHash) error
	DeleteOtherSessions(ctx context.Context, userID int64, keep TokenHash) error
	// DeleteExpired removes expired sessions and invites.
	DeleteExpired(ctx context.Context, now time.Time) error
}

// Service bundles the use cases around users and authentication.
type Service struct {
	repo Repository
	// logins limits attempts per client, codes and passwords per user.
	logins    *limiter[netip.Prefix]
	codes     *limiter[int64]
	passwords *limiter[int64]
	// hashing limits concurrent password work because each run takes about 19 MB.
	hashing chan struct{}
	now     func() time.Time
}

// NewService creates the service on top of a repository.
func NewService(repo Repository) *Service {
	return &Service{
		repo:      repo,
		logins:    newLimiter[netip.Prefix](),
		codes:     newLimiter[int64](),
		passwords: newLimiter[int64](),
		hashing:   make(chan struct{}, 2),
		now:       time.Now,
	}
}

// SetPassword sets the password of a user and logs out their devices. If there
// is no account yet, it creates the first one as admin and reports created.
func (s *Service) SetPassword(ctx context.Context, name, password string) (created bool, err error) {
	name, err = cleanName(name)
	if err != nil {
		return false, err
	}
	configured, err := s.repo.HasUsers(ctx)
	if err != nil {
		return false, err
	}
	var user User
	if configured {
		if user, _, err = s.repo.UserByName(ctx, name); err != nil {
			return false, err
		}
	}
	hash, err := s.hash(ctx, password)
	if err != nil {
		return false, err
	}
	if !configured {
		return true, s.repo.CreateUser(ctx, User{Name: name, Role: Admin, CreatedAt: s.now()}, hash)
	}
	return false, s.repo.SetPasswordHash(ctx, user.ID, hash, TokenHash{})
}

// DefaultAdmin returns the name of the first admin, who may have changed it.
func (s *Service) DefaultAdmin(ctx context.Context) (string, error) {
	users, err := s.repo.Users(ctx)
	first := User{Name: "admin"}
	for _, u := range users {
		if u.Role == Admin && (first.ID == 0 || u.ID < first.ID) {
			first = u
		}
	}
	return first.Name, err
}

// IsConfigured reports whether at least one account exists.
func (s *Service) IsConfigured(ctx context.Context) (bool, error) { return s.repo.HasUsers(ctx) }

// Users returns all accounts ordered by name.
func (s *Service) Users(ctx context.Context) ([]User, error) { return s.repo.Users(ctx) }

// DeleteUser deletes a member with their favorites and sessions. Their
// published songs stay in the library.
func (s *Service) DeleteUser(ctx context.Context, id int64) error {
	user, err := s.repo.User(ctx, id)
	if err != nil {
		return err
	}
	if user.Role == Admin {
		return ErrAdminProtected
	}
	return s.repo.DeleteUser(ctx, id)
}

// RemoveSecondFactor helps a member who lost their authenticator app.
func (s *Service) RemoveSecondFactor(ctx context.Context, id int64) error {
	user, err := s.repo.User(ctx, id)
	if err != nil {
		return err
	}
	if user.Role == Admin {
		return ErrAdminProtected
	}
	return s.repo.SetSecondFactor(ctx, id, nil, 0)
}

// ResetSecondFactor turns off the second factor of any user. It is meant for
// the command line, where access to the server is the proof of identity.
func (s *Service) ResetSecondFactor(ctx context.Context, name string) error {
	user, _, err := s.repo.UserByName(ctx, strings.TrimSpace(name))
	if err != nil {
		return err
	}
	return s.repo.SetSecondFactor(ctx, user.ID, nil, 0)
}

// CreateInvite returns the token of a one-time link for a new member.
func (s *Service) CreateInvite(ctx context.Context) (token string, expiresAt time.Time, err error) {
	return s.createInvite(ctx, 0, inviteLifetime)
}

// CreateResetLink returns the token of a one-time link with which the user can
// choose a new password.
func (s *Service) CreateResetLink(ctx context.Context, userID int64) (token string, expiresAt time.Time, err error) {
	user, err := s.repo.User(ctx, userID)
	if err != nil {
		return "", time.Time{}, err
	}
	if user.Role == Admin {
		return "", time.Time{}, ErrAdminProtected
	}
	return s.createInvite(ctx, userID, resetLifetime)
}

func (s *Service) createInvite(ctx context.Context, userID int64, lifetime time.Duration) (string, time.Time, error) {
	now := s.now()
	if err := s.repo.DeleteExpired(ctx, now); err != nil {
		return "", time.Time{}, err
	}
	token := rand.Text()
	invite := Invite{TokenHash: hashToken(token), UserID: userID, ExpiresAt: now.Add(lifetime)}
	return token, invite.ExpiresAt, s.repo.CreateInvite(ctx, invite)
}

// Invite returns the invite belonging to the token if it can still be used.
func (s *Service) Invite(ctx context.Context, token string) (Invite, error) {
	invite, err := s.repo.Invite(ctx, hashToken(token))
	if err != nil {
		return Invite{}, err
	}
	if !s.now().Before(invite.ExpiresAt) {
		return Invite{}, ErrInviteInvalid
	}
	return invite, nil
}

// AcceptInvite creates the invited account or resets the password, then logs in.
// The name is ignored for reset links. Users with a second factor get no
// session token and have to log in themselves.
func (s *Service) AcceptInvite(ctx context.Context, token, name, password, userAgent string) (User, string, error) {
	// Checked first, so strangers cannot trigger the expensive hashing.
	invite, err := s.Invite(ctx, token)
	if err != nil {
		return User{}, "", err
	}
	if invite.UserID == 0 {
		if name, err = cleanName(name); err != nil {
			return User{}, "", err
		}
	}
	hash, err := s.hash(ctx, password)
	if err != nil {
		return User{}, "", err
	}
	user, err := s.repo.AcceptInvite(ctx, invite, User{Name: name, Role: Member, CreatedAt: s.now()}, hash)
	if err != nil {
		return User{}, "", err
	}
	if user.SecondFactor {
		return user, "", nil
	}
	sessionToken, err := s.startSession(ctx, user, userAgent)
	return user, sessionToken, err
}

// LoginInput is what a user enters to log in. Code may be empty until the
// service asks for it with ErrCodeRequired.
type LoginInput struct{ Name, Password, Code string }

// Login checks the input and returns a new session token on success.
func (s *Service) Login(ctx context.Context, client netip.Addr, in LoginInput, userAgent string) (User, string, error) {
	user, stored, err := s.repo.UserByName(ctx, strings.TrimSpace(in.Name))
	unknown := errors.Is(err, ErrUserNotFound)
	if err != nil && !unknown {
		return User{}, "", err
	}
	if unknown {
		configured, err := s.repo.HasUsers(ctx)
		if err != nil {
			return User{}, "", err
		}
		if !configured {
			return User{}, "", ErrNotConfigured
		}
		// Same effort as for a known name, so response times reveal nothing.
		stored.PasswordHash = decoyHash()
	}
	if wait := s.logins.begin(clientKey(client), s.now()); wait > 0 {
		return User{}, "", &LockedError{RetryAfter: wait}
	}
	ok, err := s.checkPassword(ctx, stored.PasswordHash, in.Password)
	if err != nil {
		return User{}, "", err
	}
	if !ok || unknown {
		return User{}, "", ErrWrongCredentials
	}
	if stored.TOTPSecret != nil {
		// The password alone does not reset the limit of the client.
		if in.Code == "" {
			return User{}, "", ErrCodeRequired
		}
		if err := s.checkCode(ctx, user.ID, stored.TOTPSecret, in.Code); err != nil {
			return User{}, "", err
		}
	}
	s.logins.succeed(clientKey(client))
	token, err := s.startSession(ctx, user, userAgent)
	return user, token, err
}

func (s *Service) startSession(ctx context.Context, user User, userAgent string) (string, error) {
	now := s.now()
	if err := s.repo.DeleteExpired(ctx, now); err != nil {
		return "", err
	}
	if runes := []rune(userAgent); len(runes) > maxUserAgent {
		userAgent = string(runes[:maxUserAgent])
	}
	token := rand.Text()
	return token, s.repo.CreateSession(ctx, Session{
		TokenHash: hashToken(token),
		User:      user,
		UserAgent: userAgent,
		CreatedAt: now,
		RenewedAt: now,
		ExpiresAt: now.Add(SessionLifetime),
	})
}

// Authenticate returns the user belonging to a session token. renewed reports
// that the session was extended and the cookie should be refreshed.
func (s *Service) Authenticate(ctx context.Context, token string) (user User, renewed bool, err error) {
	hash := hashToken(token)
	session, err := s.repo.Session(ctx, hash)
	if err != nil {
		return User{}, false, err
	}
	now := s.now()
	if !now.Before(session.ExpiresAt) {
		return User{}, false, ErrNoSession
	}
	if now.Sub(session.RenewedAt) < renewInterval {
		return session.User, false, nil
	}
	if err := s.repo.RenewSession(ctx, hash, now, now.Add(SessionLifetime)); err != nil {
		return User{}, false, err
	}
	return session.User, true, nil
}

// Logout ends the session belonging to the token.
func (s *Service) Logout(ctx context.Context, token string) error {
	return s.repo.DeleteSession(ctx, hashToken(token))
}

func (s *Service) checkPassword(ctx context.Context, hash, password string) (ok bool, err error) {
	limitErr := s.limitHashing(ctx, func() { ok, err = verifyPassword(hash, password) })
	return ok, errors.Join(limitErr, err)
}

func (s *Service) hash(ctx context.Context, password string) (hash string, err error) {
	limitErr := s.limitHashing(ctx, func() { hash, err = hashPassword(password) })
	return hash, errors.Join(limitErr, err)
}

func (s *Service) limitHashing(ctx context.Context, work func()) error {
	select {
	case s.hashing <- struct{}{}:
		defer func() { <-s.hashing }()
	case <-ctx.Done():
		return ctx.Err()
	}
	work()
	// Return the memory right away instead of holding it while idle.
	debug.FreeOSMemory()
	return nil
}

// decoyHash belongs to a random password nobody knows.
var decoyHash = sync.OnceValue(func() string {
	hash, err := hashPassword(rand.Text())
	if err != nil {
		panic(err) // A random text always satisfies the password rules.
	}
	return hash
})

func hashToken(token string) TokenHash { return sha256.Sum256([]byte(token)) }
