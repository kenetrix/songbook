package storage

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"songbook/internal/auth"
	"songbook/internal/validation"
)

// Auth stores users, sessions and invites.
type Auth struct{ db *sql.DB }

var _ auth.Repository = (*Auth)(nil)

// NewAuth creates the authentication repository.
func NewAuth(db *sql.DB) *Auth { return &Auth{db: db} }

func (r *Auth) HasUsers(ctx context.Context) (exists bool, err error) {
	err = r.db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM users)`).Scan(&exists)
	return exists, err
}

// userColumns are what scanUser reads first. Only links to the provider that is
// currently set up count.
const userColumns = `u.id, u.name, u.display_name, u.title, u.role, u.created_at, u.totp_secret IS NOT NULL,
	COALESCE(u.sso_issuer = (SELECT issuer FROM sso_settings), 0)`

func (r *Auth) UserByName(ctx context.Context, name string) (auth.User, auth.Secrets, error) {
	var s auth.Secrets
	// Older accounts may differ only in the case of an umlaut, so the exact name comes first.
	user, err := scanUser(r.db.QueryRowContext(ctx, `
		SELECT `+userColumns+`, u.password_hash, u.totp_secret FROM users u
		WHERE fold_case(u.name) = fold_case(?1) ORDER BY u.name = ?1 COLLATE BINARY DESC, u.id LIMIT 1`, name),
		&s.PasswordHash, &s.TOTPSecret)
	return user, s, err
}

func (r *Auth) Secrets(ctx context.Context, userID int64) (auth.Secrets, error) {
	var s auth.Secrets
	err := r.db.QueryRowContext(ctx, `SELECT password_hash, totp_secret FROM users WHERE id = ?`, userID).
		Scan(&s.PasswordHash, &s.TOTPSecret)
	if errors.Is(err, sql.ErrNoRows) {
		return s, auth.ErrUserNotFound
	}
	return s, err
}

func (r *Auth) User(ctx context.Context, id int64) (auth.User, error) {
	return scanUser(r.db.QueryRowContext(ctx, `SELECT `+userColumns+` FROM users u WHERE u.id = ?`, id))
}

func (r *Auth) Users(ctx context.Context) ([]auth.User, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT `+userColumns+` FROM users u ORDER BY u.name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var users []auth.User
	for rows.Next() {
		user, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		users = append(users, user)
	}
	return users, rows.Err()
}

func (r *Auth) CreateUser(ctx context.Context, u auth.User, passwordHash string) error {
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		_, err := insertUser(ctx, tx, u, passwordHash)
		return err
	})
}

func (r *Auth) SetName(ctx context.Context, userID int64, name string) error {
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		if err := checkNameFree(ctx, tx, name, userID); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `UPDATE users SET name = ? WHERE id = ?`, name, userID)
		return err
	})
}

func (r *Auth) SetProfile(ctx context.Context, userID int64, displayName string, title auth.Title) error {
	_, err := r.db.ExecContext(ctx, `UPDATE users SET display_name = ?, title = ? WHERE id = ?`, displayName, title, userID)
	return err
}

func (r *Auth) SetPasswordHash(ctx context.Context, userID int64, hash string, keep auth.TokenHash) error {
	return inTx(ctx, r.db, func(tx *sql.Tx) error { return replacePassword(ctx, tx, userID, hash, keep) })
}

func (r *Auth) SetSecondFactor(ctx context.Context, userID int64, secret []byte, step int64) error {
	_, err := r.db.ExecContext(ctx, `UPDATE users SET totp_secret = ?, totp_last_step = ? WHERE id = ?`, secret, step, userID)
	return err
}

func (r *Auth) UseCode(ctx context.Context, userID int64, step int64) (bool, error) {
	res, err := r.db.ExecContext(ctx, `UPDATE users SET totp_last_step = ? WHERE id = ? AND totp_last_step < ?`, step, userID, step)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n > 0, err
}

func (r *Auth) DeleteUser(ctx context.Context, id int64) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM users WHERE id = ?`, id)
	return err
}

func (r *Auth) UserByIdentity(ctx context.Context, i auth.Identity) (auth.User, error) {
	return scanUser(r.db.QueryRowContext(ctx,
		`SELECT `+userColumns+` FROM users u WHERE u.sso_issuer = ? AND u.sso_subject = ?`, i.Issuer, i.Subject))
}

func (r *Auth) CreateLinkedUser(ctx context.Context, u auth.User, passwordHash string, i auth.Identity) (auth.User, error) {
	var id int64
	err := inTx(ctx, r.db, func(tx *sql.Tx) (err error) {
		if id, err = insertUser(ctx, tx, u, passwordHash); err != nil {
			return err
		}
		return setIdentity(ctx, tx, id, i)
	})
	if err != nil {
		return auth.User{}, err
	}
	return r.User(ctx, id)
}

func (r *Auth) SetIdentity(ctx context.Context, userID int64, i auth.Identity) error {
	return inTx(ctx, r.db, func(tx *sql.Tx) error { return setIdentity(ctx, tx, userID, i) })
}

func (r *Auth) DeleteIdentity(ctx context.Context, userID int64) error {
	_, err := r.db.ExecContext(ctx, `UPDATE users SET sso_issuer = NULL, sso_subject = NULL WHERE id = ?`, userID)
	return err
}

func (r *Auth) CreateInvite(ctx context.Context, i auth.Invite) error {
	_, err := r.db.ExecContext(ctx, `INSERT INTO invites (token_hash, user_id, expires_at) VALUES (?, NULLIF(?, 0), ?)`,
		i.TokenHash[:], i.UserID, toMillis(i.ExpiresAt))
	return err
}

func (r *Auth) Invite(ctx context.Context, token auth.TokenHash) (auth.Invite, error) {
	i := auth.Invite{TokenHash: token}
	var expires int64
	err := r.db.QueryRowContext(ctx, `
		SELECT COALESCE(i.user_id, 0), COALESCE(u.name, ''), i.expires_at
		FROM invites i LEFT JOIN users u ON u.id = i.user_id
		WHERE i.token_hash = ?`, token[:]).Scan(&i.UserID, &i.UserName, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		return auth.Invite{}, auth.ErrInviteInvalid
	}
	i.ExpiresAt = fromMillis(expires)
	return i, err
}

func (r *Auth) AcceptInvite(ctx context.Context, i auth.Invite, newUser auth.User, passwordHash string) (auth.User, error) {
	var id int64
	err := inTx(ctx, r.db, func(tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx, `DELETE FROM invites WHERE token_hash = ?`, i.TokenHash[:])
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil || n == 0 {
			return errors.Join(err, auth.ErrInviteInvalid)
		}
		if i.UserID != 0 {
			id = i.UserID
			return replacePassword(ctx, tx, id, passwordHash, auth.TokenHash{})
		}
		id, err = insertUser(ctx, tx, newUser, passwordHash)
		return err
	})
	if err != nil {
		return auth.User{}, err
	}
	return r.User(ctx, id)
}

func (r *Auth) CreateSession(ctx context.Context, s auth.Session) error {
	_, err := r.db.ExecContext(ctx, `
		INSERT INTO sessions (token_hash, user_id, user_agent, created_at, renewed_at, expires_at)
		VALUES (?, ?, ?, ?, ?, ?)`,
		s.TokenHash[:], s.User.ID, s.UserAgent, toMillis(s.CreatedAt), toMillis(s.RenewedAt), toMillis(s.ExpiresAt))
	return err
}

func (r *Auth) Session(ctx context.Context, token auth.TokenHash) (auth.Session, error) {
	s := auth.Session{TokenHash: token}
	var created, renewed, expires int64
	user, err := scanUser(r.db.QueryRowContext(ctx, `
		SELECT `+userColumns+`, s.user_agent, s.created_at, s.renewed_at, s.expires_at
		FROM sessions s JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = ?`, token[:]), &s.UserAgent, &created, &renewed, &expires)
	if errors.Is(err, auth.ErrUserNotFound) {
		return auth.Session{}, auth.ErrNoSession
	}
	s.User = user
	s.CreatedAt, s.RenewedAt, s.ExpiresAt = fromMillis(created), fromMillis(renewed), fromMillis(expires)
	return s, err
}

func (r *Auth) Sessions(ctx context.Context, userID int64, now time.Time) ([]auth.Session, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT token_hash, user_agent, created_at, renewed_at, expires_at FROM sessions
		WHERE user_id = ? AND expires_at > ? ORDER BY renewed_at DESC, created_at DESC`, userID, toMillis(now))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var sessions []auth.Session
	for rows.Next() {
		var s auth.Session
		var token []byte
		var created, renewed, expires int64
		if err := rows.Scan(&token, &s.UserAgent, &created, &renewed, &expires); err != nil {
			return nil, err
		}
		copy(s.TokenHash[:], token)
		s.CreatedAt, s.RenewedAt, s.ExpiresAt = fromMillis(created), fromMillis(renewed), fromMillis(expires)
		sessions = append(sessions, s)
	}
	return sessions, rows.Err()
}

func (r *Auth) RenewSession(ctx context.Context, token auth.TokenHash, renewedAt, expiresAt time.Time) error {
	_, err := r.db.ExecContext(ctx, `UPDATE sessions SET renewed_at = ?, expires_at = ? WHERE token_hash = ?`,
		toMillis(renewedAt), toMillis(expiresAt), token[:])
	return err
}

func (r *Auth) DeleteSession(ctx context.Context, token auth.TokenHash) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, token[:])
	return err
}

func (r *Auth) DeleteUserSession(ctx context.Context, userID int64, token auth.TokenHash) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ? AND user_id = ?`, token[:], userID)
	return err
}

func (r *Auth) DeleteOtherSessions(ctx context.Context, userID int64, keep auth.TokenHash) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?`, userID, keep[:])
	return err
}

func (r *Auth) DeleteExpired(ctx context.Context, now time.Time) error {
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE expires_at <= ?`, toMillis(now)); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `DELETE FROM invites WHERE expires_at <= ?`, toMillis(now))
		return err
	})
}

// scanUser reads userColumns and then extra.
func scanUser(row interface{ Scan(...any) error }, extra ...any) (auth.User, error) {
	var u auth.User
	var created int64
	err := row.Scan(append([]any{&u.ID, &u.Name, &u.DisplayName, &u.Title, &u.Role, &created, &u.SecondFactor, &u.Linked}, extra...)...)
	if errors.Is(err, sql.ErrNoRows) {
		return auth.User{}, auth.ErrUserNotFound
	}
	u.CreatedAt = fromMillis(created)
	return u, err
}

// checkNameFree ignores case and allows the user with the ID to keep the name.
func checkNameFree(ctx context.Context, tx *sql.Tx, name string, userID int64) error {
	var taken bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM users WHERE fold_case(name) = fold_case(?) AND id <> ?)`, name, userID).Scan(&taken); err != nil {
		return err
	}
	if taken {
		return validation.New("name", validation.Taken)
	}
	return nil
}

func insertUser(ctx context.Context, tx *sql.Tx, u auth.User, passwordHash string) (int64, error) {
	if err := checkNameFree(ctx, tx, u.Name, 0); err != nil {
		return 0, err
	}
	res, err := tx.ExecContext(ctx, `INSERT INTO users (name, role, password_hash, created_at) VALUES (?, ?, ?, ?)`,
		u.Name, u.Role, passwordHash, toMillis(u.CreatedAt))
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func setIdentity(ctx context.Context, tx *sql.Tx, userID int64, i auth.Identity) error {
	var taken bool
	if err := tx.QueryRowContext(ctx, `
		SELECT EXISTS (SELECT 1 FROM users WHERE sso_issuer = ? AND sso_subject = ? AND id <> ?)`,
		i.Issuer, i.Subject, userID).Scan(&taken); err != nil {
		return err
	}
	if taken {
		return auth.ErrIdentityTaken
	}
	_, err := tx.ExecContext(ctx, `UPDATE users SET sso_issuer = ?, sso_subject = ? WHERE id = ?`, i.Issuer, i.Subject, userID)
	return err
}

func replacePassword(ctx context.Context, tx *sql.Tx, userID int64, hash string, keep auth.TokenHash) error {
	if _, err := tx.ExecContext(ctx, `UPDATE users SET password_hash = ? WHERE id = ?`, hash, userID); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?`, userID, keep[:])
	return err
}
