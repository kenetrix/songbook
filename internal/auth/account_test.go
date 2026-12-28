package auth_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"songbook/internal/auth"
)

const newPassword = "another long password"

// enable turns on the second factor and returns the secret.
func enable(t *testing.T, ctx context.Context, s *auth.Service, user auth.User) string {
	t.Helper()
	secret := s.NewSecondFactor(user).Secret
	if err := s.EnableSecondFactor(ctx, user.ID, secret, password, auth.CurrentCode(secret, time.Now())); err != nil {
		t.Fatal(err)
	}
	time.Sleep(time.Minute) // The code of the setup is used up.
	return secret
}

func loginWithCode(ctx context.Context, s *auth.Service, name, code string) error {
	_, _, err := s.Login(ctx, client, auth.LoginInput{Name: name, Password: password, Code: code}, "")
	return err
}

func TestSecondFactor(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		boss, _, _ := login(ctx, s, "Boss", password)
		secret := s.NewSecondFactor(boss).Secret
		if err := s.EnableSecondFactor(ctx, boss.ID, secret, password, "000000"); !errors.Is(err, auth.ErrWrongCode) {
			t.Fatalf("enabled without a valid code: %v", err)
		}
		if err := s.EnableSecondFactor(ctx, boss.ID, secret, "wrong", auth.CurrentCode(secret, time.Now())); !errors.Is(err, auth.ErrWrongPassword) {
			t.Fatalf("enabled without the password: %v", err)
		}
		secret = enable(t, ctx, s, boss)
		if err := s.EnableSecondFactor(ctx, boss.ID, secret, password, auth.CurrentCode(secret, time.Now())); !errors.Is(err, auth.ErrSecondFactorActive) {
			t.Fatalf("replaced without the old factor: %v", err)
		}

		if err := loginWithCode(ctx, s, "Boss", ""); !errors.Is(err, auth.ErrCodeRequired) {
			t.Fatalf("login without code: %v", err)
		}
		if _, _, err := login(ctx, s, "Boss", "wrong"); !errors.Is(err, auth.ErrWrongCredentials) {
			t.Fatalf("a wrong password reveals the second factor: %v", err)
		}
		code := auth.CurrentCode(secret, time.Now())
		if err := loginWithCode(ctx, s, "Boss", code); err != nil {
			t.Fatal(err)
		}
		if err := loginWithCode(ctx, s, "Boss", code); !errors.Is(err, auth.ErrWrongCode) {
			t.Fatalf("code used twice: %v", err)
		}

		time.Sleep(time.Minute)
		if err := s.DisableSecondFactor(ctx, boss.ID, password, "000000"); !errors.Is(err, auth.ErrWrongCode) {
			t.Fatalf("disabled without a valid code: %v", err)
		}
		if err := s.DisableSecondFactor(ctx, boss.ID, password, auth.CurrentCode(secret, time.Now())); err != nil {
			t.Fatal(err)
		}
		if err := loginWithCode(ctx, s, "Boss", ""); err != nil {
			t.Fatal(err)
		}
	})
}

func TestGuessingCodesLocksTheUserEverywhere(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		boss, _, _ := login(ctx, s, "Boss", password)
		enable(t, ctx, s, boss)
		addr := client
		guess := func() error {
			addr = addr.Next()
			_, _, err := s.Login(ctx, addr, auth.LoginInput{Name: "Boss", Password: password, Code: "x"}, "")
			return err
		}
		for range 5 {
			if err := guess(); !errors.Is(err, auth.ErrWrongCode) {
				t.Fatal(err)
			}
		}
		var locked *auth.LockedError
		if err := guess(); !errors.As(err, &locked) {
			t.Fatalf("still guessing from another address: %v", err)
		}
	})
}

func TestResetLinkDoesNotBypassSecondFactor(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		mia, _ := invite(t, ctx, s, "Mia")
		enable(t, ctx, s, mia)
		link, _, err := s.CreateResetLink(ctx, mia.ID)
		if err != nil {
			t.Fatal(err)
		}
		if _, token, err := s.AcceptInvite(ctx, link, "", password, ""); err != nil || token != "" {
			t.Fatalf("token=%q err=%v", token, err)
		}
		if err := s.RemoveSecondFactor(ctx, mia.ID); err != nil {
			t.Fatal(err)
		}
		if err := loginWithCode(ctx, s, "Mia", ""); err != nil {
			t.Fatal(err)
		}
	})
}

func TestAdminLoginCannotBeResetInTheApp(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		boss, _, _ := login(ctx, s, "Boss", password)
		enable(t, ctx, s, boss)
		if err := s.RemoveSecondFactor(ctx, boss.ID); !errors.Is(err, auth.ErrAdminProtected) {
			t.Fatal(err)
		}
		if _, _, err := s.CreateResetLink(ctx, boss.ID); !errors.Is(err, auth.ErrAdminProtected) {
			t.Fatal(err)
		}
		if err := s.ResetSecondFactor(ctx, "boss"); err != nil { // on the server
			t.Fatal(err)
		}
		if err := loginWithCode(ctx, s, "Boss", ""); err != nil {
			t.Fatal(err)
		}
	})
}

func TestChangePasswordKeepsOnlyThisDevice(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		boss, here, _ := login(ctx, s, "Boss", password)
		_, other, _ := login(ctx, s, "Boss", password)
		if err := s.ChangePassword(ctx, boss.ID, here, "wrong", newPassword); !errors.Is(err, auth.ErrWrongPassword) {
			t.Fatal(err)
		}
		if err := s.ChangePassword(ctx, boss.ID, here, password, newPassword); err != nil {
			t.Fatal(err)
		}
		if _, _, err := s.Authenticate(ctx, here); err != nil {
			t.Fatalf("this device was logged out: %v", err)
		}
		if _, _, err := s.Authenticate(ctx, other); !errors.Is(err, auth.ErrNoSession) {
			t.Fatalf("other device still logged in: %v", err)
		}
		if _, _, err := login(ctx, s, "Boss", newPassword); err != nil {
			t.Fatal(err)
		}
	})
}

func TestEndSessions(t *testing.T) {
	withService(t, func(t *testing.T, ctx context.Context, s *auth.Service) {
		boss, here, _ := login(ctx, s, "Boss", password)
		mia, foreign := invite(t, ctx, s, "Mia")
		login(ctx, s, "Boss", password)
		login(ctx, s, "Boss", password)

		sessions, current, err := s.Sessions(ctx, boss.ID, here)
		if err != nil || len(sessions) != 3 {
			t.Fatalf("%d sessions, err=%v", len(sessions), err)
		}
		// Nobody can log out devices of others.
		_, foreignID, _ := s.Sessions(ctx, mia.ID, foreign)
		if err := s.EndSession(ctx, boss.ID, foreignID); err != nil {
			t.Fatal(err)
		}
		if _, _, err := s.Authenticate(ctx, foreign); err != nil {
			t.Fatalf("device of another user logged out: %v", err)
		}
		for _, session := range sessions {
			if session.ID() != current {
				if err := s.EndSession(ctx, boss.ID, session.ID()); err != nil {
					t.Fatal(err)
				}
				break
			}
		}
		if sessions, _, _ = s.Sessions(ctx, boss.ID, here); len(sessions) != 2 {
			t.Fatalf("%d sessions after ending one", len(sessions))
		}
		if err := s.EndOtherSessions(ctx, boss.ID, here); err != nil {
			t.Fatal(err)
		}
		if sessions, _, _ = s.Sessions(ctx, boss.ID, here); len(sessions) != 1 || sessions[0].ID() != current {
			t.Fatalf("left: %+v", sessions)
		}
	})
}
