// Package httpapi exposes the application over HTTP.
// It translates between JSON and the domain logic and contains no rules itself.
package httpapi

import (
	"io/fs"
	"log/slog"
	"net/http"
	"net/netip"

	"songbook/internal/auth"
	"songbook/internal/song"
	"songbook/internal/sso"
	"songbook/internal/update"
)

// Options contains everything the HTTP server needs.
type Options struct {
	Songs          *song.Service
	Auth           *auth.Service
	SSO            *sso.Service
	Updates        *update.Service
	Logger         *slog.Logger
	Frontend       fs.FS
	TrustedProxies []netip.Prefix
}

type server struct {
	songs          *song.Service
	auth           *auth.Service
	sso            *sso.Service
	updates        *update.Service
	log            *slog.Logger
	trustedProxies []netip.Prefix
}

// New builds the complete HTTP handler.
func New(o Options) http.Handler {
	s := &server{
		songs:          o.Songs,
		auth:           o.Auth,
		sso:            o.SSO,
		updates:        o.Updates,
		log:            o.Logger,
		trustedProxies: o.TrustedProxies,
	}

	// Everything below /api/ requires a login unless it is listed under public.
	private := http.NewServeMux()
	private.HandleFunc("GET /api/session", s.handle(s.getSession))
	private.HandleFunc("DELETE /api/session", s.handle(s.logout))
	private.HandleFunc("PUT /api/account/name", s.handle(s.changeName))
	private.HandleFunc("PUT /api/account/profile", s.handle(s.changeProfile))
	private.HandleFunc("PUT /api/account/password", s.handle(s.changePassword))
	private.HandleFunc("GET /api/account/sessions", s.handle(s.listSessions))
	private.HandleFunc("DELETE /api/account/sessions", s.handle(s.endOtherSessions))
	private.HandleFunc("DELETE /api/account/sessions/{id}", s.handle(s.endSession))
	private.HandleFunc("POST /api/account/second-factor/proposal", s.handle(s.proposeSecondFactor))
	private.HandleFunc("PUT /api/account/second-factor", s.handle(s.enableSecondFactor))
	private.HandleFunc("DELETE /api/account/second-factor", s.handle(s.disableSecondFactor))
	private.HandleFunc("POST /api/account/sso", s.handle(s.beginLink))
	private.HandleFunc("DELETE /api/account/sso", s.handle(s.unlink))
	private.HandleFunc("GET /api/songs", s.handle(s.listSongs))
	private.HandleFunc("GET /api/version", s.handle(s.getVersion))
	private.HandleFunc("GET /api/tags", s.handle(s.listTags))
	private.HandleFunc("GET /api/favorites", s.handle(s.listFavorites))
	private.HandleFunc("GET /api/songs/{id}", s.handle(s.getSong))
	private.HandleFunc("PUT /api/songs/{id}/favorite", s.handle(s.setFavorite))
	private.HandleFunc("PUT /api/songs/{id}/arrangements/{arrangement}/play-settings", s.handle(s.savePlaySettings))
	private.HandleFunc("POST /api/files", s.handle(s.uploadFile))
	private.HandleFunc("GET /api/files/{id}", s.handle(s.getFile))
	private.HandleFunc("GET /api/requests", s.handle(s.listRequests))
	private.HandleFunc("POST /api/requests", s.handle(s.createRequest))
	private.HandleFunc("DELETE /api/requests/{id}", s.handle(s.withdrawRequest))

	private.HandleFunc("POST /api/songs", s.adminOnly(s.createSong))
	private.HandleFunc("PUT /api/songs/{id}", s.adminOnly(s.updateSong))
	private.HandleFunc("DELETE /api/songs/{id}", s.adminOnly(s.deleteSong))
	private.HandleFunc("PUT /api/requests/{id}/review", s.adminOnly(s.reviewRequest))
	private.HandleFunc("GET /api/update", s.adminOnly(s.getUpdate))
	private.HandleFunc("GET /api/update/latest", s.adminOnly(s.getLatestVersion))
	private.HandleFunc("POST /api/update", s.adminOnly(s.requestUpdate))
	private.HandleFunc("GET /api/sso/settings", s.adminOnly(s.getSSOSettings))
	private.HandleFunc("PUT /api/sso/settings", s.adminOnly(s.saveSSOSettings))
	private.HandleFunc("DELETE /api/sso/settings", s.adminOnly(s.deleteSSOSettings))
	private.HandleFunc("GET /api/users", s.adminOnly(s.listUsers))
	private.HandleFunc("DELETE /api/users/{id}", s.adminOnly(s.deleteUser))
	private.HandleFunc("POST /api/users/{id}/reset-link", s.adminOnly(s.createResetLink))
	private.HandleFunc("DELETE /api/users/{id}/second-factor", s.adminOnly(s.removeSecondFactor))
	private.HandleFunc("POST /api/invites", s.adminOnly(s.createInvite))
	private.HandleFunc("/api/", s.handle(func(http.ResponseWriter, *http.Request) error { return errRouteNotFound }))

	public := http.NewServeMux()
	public.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok\n")) })
	public.HandleFunc("POST /api/session", s.handle(s.login))
	public.HandleFunc("GET /api/sso", s.handle(s.getSSO))
	public.HandleFunc("GET /api/sso/start", s.startSSO)
	public.HandleFunc("GET /api/sso/callback", s.finishSSO)
	public.HandleFunc("POST /api/invites/inspect", s.handle(s.inspectInvite))
	public.HandleFunc("POST /api/invites/accept", s.handle(s.acceptInvite))
	public.Handle("/api/", s.requireSession(private))
	public.Handle("/", frontend(o.Frontend))

	csrf := http.NewCrossOriginProtection()
	csrf.SetDenyHandler(s.handle(func(http.ResponseWriter, *http.Request) error { return errCrossOrigin }))
	return s.recoverPanics(securityHeaders(csrf.Handler(public)))
}
