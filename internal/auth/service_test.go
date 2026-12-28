package auth_test

import (
	"context"
	"errors"
	"net/netip"
	"path/filepath"
	"testing"
	"testing/synctest"
	"time"

	"songbook/internal/auth"
	"songbook/internal/storage"
	"songbook/internal/validation"
)

const password = "a long test password"

var client = netip.MustParseAddr("203.0.113.5")

// withService runs the test with a fake clock, so deadlines can be tested
// without waiting. The service has one admin account called "Boss".
func withService(t *testing.T, test func(t *testing.T, ctx context.Context, s *auth.Service)) {
	path := filepath.Join(t.TempDir(), "test.db")
	synctest.Test(t, func(t *testing.T) {
		ctx := t.Context()
		db, err := storage.Open(ctx, path)
		if err != nil {
			t.Fatal(err)
		}
		defer db.Close()
		s := auth.NewService(storage.NewAuth(db))
		if created, err := s.SetPassword(ctx, "Boss", password); err != nil || !created {
			t.Fatalf("first account: created=%v err=%v", created, err)
		}
		test(t, ctx, s)
	})
}

func login(ctx context.Context, s *auth.Service, name, password string) (auth.User, string, error) {
	return s.Login(ctx, client, auth.LoginInput{Name: name, Password: password}, "test")
}

func invite(t *testing.T, ctx context.Context, s *auth.Service, name string) (auth.User, string) {
	t.Helper()
	link, _, err := s.CreateInvite(ctx)
	if err != nil {
		t.Fatal(err)
	}
	user, session, err := s.AcceptInvite(ctx, link, name, password, "test")
	if err != nil {
		t.Fatal(err)
	}
	return user, session
}

func TestSessionLifetime(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		_, token, err := login(ctx, s, "boss", password) // names ignore case
		if err != nil {
			t.Fatal(err)
		}
		if user, renewed, err := s.Authenticate(ctx, token); err != nil || renewed || user.Role != auth.Admin {
			t.Fatalf("fresh session: user=%+v renewed=%v err=%v", user, renewed, err)
		}
		time.Sleep(60 * 24 * time.Hour)
		if _, renewed, err := s.Authenticate(ctx, token); err != nil || !renewed {
			t.Fatalf("renewal: renewed=%v err=%v", renewed, err)
		}
		time.Sleep(60 * 24 * time.Hour)
		if _, _, err := s.Authenticate(ctx, token); err != nil {
			t.Fatalf("renewed session expired: %v", err)
		}
		time.Sleep(auth.SessionLifetime)
		if _, _, err := s.Authenticate(ctx, token); !errors.Is(err, auth.ErrNoSession) {
			t.Fatalf("expired session accepted: %v", err)
		}
	})
}

func TestInviteCreatesMemberOnce(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		link, _, err := s.CreateInvite(ctx)
		if err != nil {
			t.Fatal(err)
		}
		var invalid *validation.Error
		if _, _, err := s.AcceptInvite(ctx, link, "BOSS", password, ""); !errors.As(err, &invalid) || invalid.Code != validation.Taken {
			t.Fatalf("taken name: %v", err)
		}
		if _, _, err := s.AcceptInvite(ctx, link, "Mia", "short", ""); !errors.As(err, &invalid) || invalid.Code != validation.TooShort {
			t.Fatalf("short password: %v", err)
		}
		user, session, err := s.AcceptInvite(ctx, link, " Mia ", password, "") // failures did not use up the link
		if err != nil || user.Name != "Mia" || user.Role != auth.Member {
			t.Fatalf("user=%+v err=%v", user, err)
		}
		if _, _, err := s.Authenticate(ctx, session); err != nil {
			t.Fatalf("not logged in after accepting: %v", err)
		}
		if _, _, err := s.AcceptInvite(ctx, link, "Second", password, ""); !errors.Is(err, auth.ErrInviteInvalid) {
			t.Fatalf("link used twice: %v", err)
		}
	})
}

func TestInviteExpires(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		link, _, _ := s.CreateInvite(ctx)
		time.Sleep(7 * 24 * time.Hour)
		if _, err := s.Invite(ctx, link); !errors.Is(err, auth.ErrInviteInvalid) {
			t.Fatalf("expired link accepted: %v", err)
		}
	})
}

func TestResetLinkReplacesPasswordAndEndsSessions(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		mia, oldSession := invite(t, ctx, s, "Mia")
		link, _, err := s.CreateResetLink(ctx, mia.ID)
		if err != nil {
			t.Fatal(err)
		}
		const newPassword = "another long password"
		if user, _, err := s.AcceptInvite(ctx, link, "ignored", newPassword, ""); err != nil || user != mia {
			t.Fatalf("user=%+v err=%v", user, err)
		}
		if _, _, err := s.Authenticate(ctx, oldSession); !errors.Is(err, auth.ErrNoSession) {
			t.Fatalf("old session still valid: %v", err)
		}
		if _, _, err := login(ctx, s, "Mia", password); !errors.Is(err, auth.ErrWrongCredentials) {
			t.Fatalf("old password still valid: %v", err)
		}
		if _, _, err := login(ctx, s, "Mia", newPassword); err != nil {
			t.Fatal(err)
		}
	})
}

func TestDeleteUser(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		mia, session := invite(t, ctx, s, "Mia")
		if err := s.DeleteUser(ctx, mia.ID); err != nil {
			t.Fatal(err)
		}
		if _, _, err := s.Authenticate(ctx, session); !errors.Is(err, auth.ErrNoSession) {
			t.Fatalf("deleted user still logged in: %v", err)
		}
		boss, _, _ := login(ctx, s, "Boss", password)
		if err := s.DeleteUser(ctx, boss.ID); !errors.Is(err, auth.ErrAdminProtected) {
			t.Fatalf("admin deleted: %v", err)
		}
	})
}

func TestUnknownNameLooksLikeWrongPassword(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		if _, _, err := login(ctx, s, "Nobody", password); !errors.Is(err, auth.ErrWrongCredentials) {
			t.Fatal(err)
		}
	})
}
