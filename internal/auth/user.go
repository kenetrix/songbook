package auth

import (
	"strings"
	"time"

	"songbook/internal/validation"
)

// Role decides what a user may do.
type Role string

const (
	// Admin manages the library, reviews requests and manages users.
	Admin Role = "admin"
	// Member reads the library, keeps favorites and requests songs.
	Member Role = "member"
)

// Title is a playful description that users choose for themselves. It may be empty.
// The frontend has the texts: web/src/lib/i18n/de.ts
type Title string

var titles = []Title{
	"rockstar", "newbie", "shy", "campfireHero", "keyWizard",
	"stringAcrobat", "headbanger", "showerSinger", "virtuoso", "nightOwl",
}

const maxNameLength = 50

// User is an account.
type User struct {
	ID int64
	// Name is for logging in and unique.
	Name string
	// DisplayName is what others see. It is empty if that is the name.
	DisplayName string
	Title       Title
	Role        Role
	CreatedAt   time.Time
	// SecondFactor reports whether logging in needs a code as well.
	SecondFactor bool
	// Linked reports whether the user can log in through the external provider.
	Linked bool
}

// Secrets are what a user proves their identity with.
type Secrets struct {
	PasswordHash string
	// TOTPSecret is nil if there is no second factor.
	TOTPSecret []byte
}

// Invite is a one-time link. With a UserID it resets that user's password,
// otherwise it creates a new member account.
type Invite struct {
	TokenHash TokenHash
	UserID    int64
	// UserName is the name belonging to UserID.
	UserName  string
	ExpiresAt time.Time
}

func cleanName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", validation.New("name", validation.Required)
	}
	return name, validation.MaxLength("name", name, maxNameLength)
}
