package httpapi

import (
	"net/http"

	"songbook/internal/update"
)

// Counterpart in the frontend: web/src/lib/api/admin.ts

// getVersion is for everybody, unlike the rest of this file.
func (s *server) getVersion(w http.ResponseWriter, _ *http.Request) error {
	return s.writeJSON(w, http.StatusOK, map[string]string{"version": s.updates.Current()})
}

type updateJSON struct {
	Current   string       `json:"current"`
	Supported bool         `json:"supported"`
	Phase     update.Phase `json:"phase"`
	Version   string       `json:"version"`
	Reason    string       `json:"reason"`
}

func (s *server) getUpdate(w http.ResponseWriter, _ *http.Request) error {
	status, err := s.updates.Status()
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, updateJSON(status))
}

// getLatestVersion is separate, because it has to wait for another server.
func (s *server) getLatestVersion(w http.ResponseWriter, r *http.Request) error {
	latest, err := s.updates.Latest(r.Context())
	if err != nil {
		s.log.Warn("check for updates failed", "error", err)
		return errUpdateCheck
	}
	status, err := s.updates.Status()
	if err != nil {
		return err
	}
	return s.writeJSON(w, http.StatusOK, map[string]any{
		"version": latest, "newer": update.IsNewer(latest, status.Current),
	})
}

func (s *server) requestUpdate(w http.ResponseWriter, _ *http.Request) error {
	if err := s.updates.Request(); err != nil {
		return err
	}
	s.log.Info("update requested")
	w.WriteHeader(http.StatusNoContent)
	return nil
}
