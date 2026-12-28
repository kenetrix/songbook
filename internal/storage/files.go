package storage

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"songbook/internal/song"
)

func (r *Songs) AddFile(ctx context.Context, f song.File) (int64, error) {
	res, err := r.db.ExecContext(ctx,
		`INSERT INTO files (name, data, uploaded_by, created_at) VALUES (?, ?, ?, ?)`,
		f.Name, f.Data, f.UploadedBy, toMillis(f.CreatedAt))
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *Songs) File(ctx context.Context, id int64) (song.File, error) {
	f := song.File{ID: id}
	var created int64
	err := r.db.QueryRowContext(ctx,
		`SELECT name, data, COALESCE(uploaded_by, 0), created_at FROM files WHERE id = ?`, id).
		Scan(&f.Name, &f.Data, &f.UploadedBy, &created)
	if errors.Is(err, sql.ErrNoRows) {
		return song.File{}, song.ErrFileNotFound
	}
	f.CreatedAt = fromMillis(created)
	return f, err
}

func (r *Songs) FileVisible(ctx context.Context, v song.Viewer, id int64) (bool, error) {
	var visible bool
	err := r.db.QueryRowContext(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM files f WHERE f.id = ? AND (? OR f.uploaded_by = ? OR EXISTS (
				SELECT 1 FROM arrangements a JOIN songs s ON s.id = a.song_id
				WHERE (a.file_id = f.id OR EXISTS (
					SELECT 1 FROM arrangement_pages p WHERE p.arrangement_id = a.id AND p.file_id = f.id))
				AND (s.status = 'published' OR s.requested_by = ?))))`,
		id, v.Admin, v.UserID, v.UserID).Scan(&visible)
	return visible, err
}

func (r *Songs) DeleteUnusedFiles(ctx context.Context, before time.Time) error {
	_, err := r.db.ExecContext(ctx, `
		DELETE FROM files WHERE created_at < ?
		AND NOT EXISTS (SELECT 1 FROM arrangements a WHERE a.file_id = files.id)
		AND NOT EXISTS (SELECT 1 FROM arrangement_pages p WHERE p.file_id = files.id)`, toMillis(before))
	return err
}
