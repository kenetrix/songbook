package storage

import (
	"errors"
	"path/filepath"
	"testing"

	"songbook/internal/auth"
	"songbook/internal/validation"
)

func TestNamesIgnoreCaseOfUmlauts(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	repo := NewAuth(db)
	for _, name := range []string{"Jörg", "Mia"} {
		if err := repo.CreateUser(ctx, auth.User{Name: name, Role: auth.Member}, "hash"); err != nil {
			t.Fatal(err)
		}
	}
	mia, _, err := repo.UserByName(ctx, "mia")
	if err != nil {
		t.Fatal(err)
	}

	for _, name := range []string{"JÖRG", "jörg", "Jo\u0308rg"} {
		if user, _, err := repo.UserByName(ctx, name); err != nil || user.Name != "Jörg" {
			t.Errorf("%q: found %q, err=%v", name, user.Name, err)
		}
		var invalid *validation.Error
		if err := repo.SetName(ctx, mia.ID, name); !errors.As(err, &invalid) || invalid.Code != validation.Taken {
			t.Errorf("rename to %q: %v", name, err)
		}
		if err := repo.CreateUser(ctx, auth.User{Name: name, Role: auth.Member}, "hash"); !errors.As(err, &invalid) || invalid.Code != validation.Taken {
			t.Errorf("create %q: %v", name, err)
		}
	}
	if err := repo.SetName(ctx, mia.ID, "Jorg"); err != nil {
		t.Errorf("a different name: %v", err)
	}
	jorg, _, _ := repo.UserByName(ctx, "Jörg")
	if err := repo.SetName(ctx, jorg.ID, "JÖRG"); err != nil {
		t.Errorf("own name in another spelling: %v", err)
	}
}

// Before umlauts were compared, two such accounts could exist.
func TestExactNameWins(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.ExecContext(ctx, `INSERT INTO users (name, role, password_hash, created_at)
		VALUES ('Jörg', 'member', 'a', 0), ('JÖRG', 'member', 'b', 0)`); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"Jörg", "JÖRG"} {
		if user, _, err := NewAuth(db).UserByName(ctx, name); err != nil || user.Name != name {
			t.Errorf("%q: found %q, err=%v", name, user.Name, err)
		}
	}
}
