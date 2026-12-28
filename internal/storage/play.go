package storage

import (
	"context"

	"songbook/internal/song"
)

func (r *Songs) SavePlaySettings(ctx context.Context, userID, arrangementID int64, p song.PlaySettings) error {
	_, err := r.db.ExecContext(ctx, `
		INSERT INTO play_settings (user_id, arrangement_id, transpose, capo, scroll_speed)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT DO UPDATE SET
			transpose = excluded.transpose, capo = excluded.capo, scroll_speed = excluded.scroll_speed`,
		userID, arrangementID, p.Transpose, p.Capo, p.ScrollSpeed)
	return err
}

// playSettings returns the settings of a user by arrangement ID.
func (r *Songs) playSettings(ctx context.Context, userID, songID int64) (map[int64]song.PlaySettings, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT p.arrangement_id, p.transpose, p.capo, p.scroll_speed
		FROM play_settings p JOIN arrangements a ON a.id = p.arrangement_id
		WHERE a.song_id = ? AND p.user_id = ?`, songID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := map[int64]song.PlaySettings{}
	for rows.Next() {
		var id int64
		var p song.PlaySettings
		if err := rows.Scan(&id, &p.Transpose, &p.Capo, &p.ScrollSpeed); err != nil {
			return nil, err
		}
		result[id] = p
	}
	return result, rows.Err()
}
