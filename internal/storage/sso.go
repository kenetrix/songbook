package storage

import (
	"context"
	"database/sql"
	"errors"

	"songbook/internal/sso"
)

// SSO stores the connection to the login provider.
type SSO struct{ db *sql.DB }

var _ sso.Repository = (*SSO)(nil)

// NewSSO creates the repository.
func NewSSO(db *sql.DB) *SSO { return &SSO{db: db} }

func (r *SSO) SSOSettings(ctx context.Context) (sso.Settings, error) {
	var s sso.Settings
	err := r.db.QueryRowContext(ctx, `
		SELECT name, issuer, client_id, client_secret, origin, create_users FROM sso_settings`).
		Scan(&s.Name, &s.Issuer, &s.ClientID, &s.ClientSecret, &s.Origin, &s.CreateUsers)
	if errors.Is(err, sql.ErrNoRows) {
		return sso.Settings{}, sso.ErrDisabled
	}
	return s, err
}

func (r *SSO) SaveSSOSettings(ctx context.Context, s sso.Settings) error {
	_, err := r.db.ExecContext(ctx, `
		INSERT OR REPLACE INTO sso_settings (id, name, issuer, client_id, client_secret, origin, create_users)
		VALUES (1, ?, ?, ?, ?, ?, ?)`, s.Name, s.Issuer, s.ClientID, s.ClientSecret, s.Origin, s.CreateUsers)
	return err
}

func (r *SSO) DeleteSSOSettings(ctx context.Context) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sso_settings`)
	return err
}
