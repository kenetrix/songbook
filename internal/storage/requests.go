package storage

import (
	"context"
	"time"

	"songbook/internal/song"
)

func (r *Songs) PendingRequests(ctx context.Context) ([]song.Request, error) {
	return r.requests(ctx, `WHERE s.status = 'pending' ORDER BY s.created_at, s.id`)
}

func (r *Songs) RequestsBy(ctx context.Context, userID int64) ([]song.Request, error) {
	return r.requests(ctx, `WHERE s.requested_by = ? ORDER BY s.created_at DESC, s.id DESC`, userID)
}

func (r *Songs) requests(ctx context.Context, condition string, args ...any) ([]song.Request, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT s.id, s.title, s.artist, s.status, s.review_note, COALESCE(NULLIF(u.display_name, ''), u.name, ''), s.created_at
		FROM songs s LEFT JOIN users u ON u.id = s.requested_by `+condition, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []song.Request
	for rows.Next() {
		var q song.Request
		var created int64
		if err := rows.Scan(&q.ID, &q.Title, &q.Artist, &q.Status, &q.ReviewNote, &q.RequestedBy, &created); err != nil {
			return nil, err
		}
		q.CreatedAt = fromMillis(created)
		result = append(result, q)
	}
	return result, rows.Err()
}

func (r *Songs) Review(ctx context.Context, id int64, status song.Status, note string, at time.Time) error {
	return requireRow(r.db.ExecContext(ctx, `
		UPDATE songs SET status = ?, review_note = ?, updated_at = ?
		WHERE id = ? AND status <> 'published'`, status, note, toMillis(at), id))
}

func (r *Songs) DeleteRequest(ctx context.Context, userID, id int64) error {
	return requireRow(r.db.ExecContext(ctx,
		`DELETE FROM songs WHERE id = ? AND requested_by = ? AND status <> 'published'`, id, userID))
}
