package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"strconv"

	"songbook/internal/auth"
	"songbook/internal/song"
	"songbook/internal/sso"
	"songbook/internal/update"
	"songbook/internal/validation"
)

const maxBodyBytes = 2 << 20

var (
	errRouteNotFound = errors.New("unknown route")
	errBadRequest    = errors.New("malformed request")
	errUpdateCheck   = errors.New("could not check for updates")
	errCrossOrigin   = errors.New("cross-origin request rejected")
)

// errorBody is the uniform error format of the API. Clients translate Code,
// Message is meant for developers.
// Counterpart in the frontend: web/src/lib/api/client.ts
type errorBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Field   string `json:"field,omitempty"`
	// Limit is the violated minimum or maximum of a validation error.
	Limit int `json:"limit,omitempty"`
	// RetryAfter is the remaining lockout in seconds.
	RetryAfter int `json:"retryAfter,omitempty"`
}

// handlerFunc is an HTTP handler that may fail.
type handlerFunc func(http.ResponseWriter, *http.Request) error

// handle lets handlers return errors instead of writing them.
func (s *server) handle(fn handlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := fn(w, r); err != nil {
			s.writeError(w, r, err)
		}
	}
}

func (s *server) writeError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, context.Canceled) {
		return // The client closed the connection.
	}
	status, body := describeError(err)
	if status == http.StatusInternalServerError {
		s.log.Error("request failed", "method", r.Method, "path", r.URL.Path, "error", err)
	}
	if body.RetryAfter > 0 {
		w.Header().Set("Retry-After", strconv.Itoa(body.RetryAfter))
	}
	s.writeJSON(w, status, map[string]errorBody{"error": body})
}

// describeError is the only place that translates errors for clients. It must
// not use 502 to 504: the app takes them as a proxy that cannot reach the server.
// The same goes for a 403 without an error body.
func describeError(err error) (int, errorBody) {
	var invalid *validation.Error
	var locked *auth.LockedError
	var tooLarge *http.MaxBytesError

	status, body := http.StatusInternalServerError, errorBody{Code: "internal", Message: "internal server error"}
	switch {
	case errors.As(err, &invalid):
		status, body = http.StatusUnprocessableEntity, errorBody{
			Code: string(invalid.Code), Message: invalid.Error(), Field: invalid.Field, Limit: invalid.Limit}
	case errors.As(err, &locked):
		seconds := int(math.Ceil(locked.RetryAfter.Seconds()))
		status, body = http.StatusTooManyRequests, errorBody{
			Code: "locked", Message: locked.Error(), RetryAfter: seconds}
	case errors.As(err, &tooLarge):
		status, body = http.StatusRequestEntityTooLarge, errorBody{Code: "too_large", Message: "request body too large"}
	case errors.Is(err, auth.ErrWrongCredentials):
		status, body = http.StatusUnauthorized, errorBody{Code: "wrong_credentials", Message: "wrong name or password"}
	case errors.Is(err, auth.ErrCodeRequired):
		status, body = http.StatusUnauthorized, errorBody{Code: "code_required", Message: err.Error()}
	case errors.Is(err, auth.ErrWrongCode):
		status, body = http.StatusForbidden, errorBody{Code: "wrong_code", Message: err.Error()}
	case errors.Is(err, auth.ErrWrongPassword):
		status, body = http.StatusForbidden, errorBody{Code: "wrong_password", Message: err.Error()}
	case errors.Is(err, auth.ErrSecondFactorActive):
		status, body = http.StatusConflict, errorBody{Code: "second_factor_active", Message: err.Error()}
	case errors.Is(err, auth.ErrNoSession):
		status, body = http.StatusUnauthorized, errorBody{Code: "unauthenticated", Message: "login required"}
	case errors.Is(err, auth.ErrNotConfigured):
		status, body = http.StatusServiceUnavailable, errorBody{Code: "not_configured",
			Message: "no account set up, run \"songbook set-password\" on the server"}
	case errors.Is(err, errForbidden):
		status, body = http.StatusForbidden, errorBody{Code: "forbidden", Message: err.Error()}
	case errors.Is(err, errCrossOrigin):
		status, body = http.StatusForbidden, errorBody{Code: "forbidden", Message: err.Error()}
	case errors.Is(err, auth.ErrAdminProtected):
		status, body = http.StatusConflict, errorBody{Code: "admin_protected", Message: err.Error()}
	case errors.Is(err, auth.ErrInviteInvalid):
		status, body = http.StatusGone, errorBody{Code: "invite_invalid", Message: "invite is invalid or expired"}
	case errors.Is(err, auth.ErrUserNotFound):
		status, body = http.StatusNotFound, errorBody{Code: "user_not_found", Message: "user not found"}
	case errors.Is(err, song.ErrNotFound):
		status, body = http.StatusNotFound, errorBody{Code: "not_found", Message: "song not found"}
	case errors.Is(err, song.ErrFileNotFound):
		status, body = http.StatusNotFound, errorBody{Code: "file_not_found", Message: "file not found"}
	case errors.Is(err, update.ErrUnsupported):
		status, body = http.StatusConflict, errorBody{Code: "update_unsupported", Message: err.Error()}
	case errors.Is(err, errUpdateCheck):
		status, body = http.StatusFailedDependency, errorBody{Code: "update_check_failed", Message: err.Error()}
	case errors.Is(err, errRouteNotFound):
		status, body = http.StatusNotFound, errorBody{Code: "not_found", Message: "unknown route"}
	case errors.Is(err, errBadRequest):
		status, body = http.StatusBadRequest, errorBody{Code: "bad_request", Message: "malformed request"}
	case errors.Is(err, auth.ErrIdentityUnknown):
		status, body = http.StatusForbidden, errorBody{Code: "sso_unknown_account", Message: err.Error()}
	case errors.Is(err, auth.ErrIdentityTaken):
		status, body = http.StatusConflict, errorBody{Code: "sso_account_taken", Message: err.Error()}
	case errors.Is(err, sso.ErrDisabled):
		status, body = http.StatusNotFound, errorBody{Code: "sso_disabled", Message: err.Error()}
	case errors.Is(err, sso.ErrUnreachable):
		status, body = http.StatusFailedDependency, errorBody{Code: "sso_unreachable", Message: sso.ErrUnreachable.Error()}
	case errors.Is(err, sso.ErrFlowInvalid):
		status, body = http.StatusForbidden, errorBody{Code: "sso_expired", Message: err.Error()}
	case errors.Is(err, sso.ErrRejected):
		status, body = http.StatusForbidden, errorBody{Code: "sso_rejected", Message: sso.ErrRejected.Error()}
	}
	return status, body
}

func (s *server) writeJSON(w http.ResponseWriter, status int, v any) error {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		s.log.Debug("response not fully sent", "error", err)
	}
	return nil
}

func readJSON(w http.ResponseWriter, r *http.Request, v any) error {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return err
		}
		return errBadRequest
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return errBadRequest
	}
	return nil
}
