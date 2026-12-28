package httpapi_test

import (
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"

	"songbook/internal/auth"
	"songbook/internal/httpapi"
	"songbook/internal/song"
	"songbook/internal/sso"
	"songbook/internal/storage"
	"songbook/internal/update"
)

const password = "a long test password"

type api struct {
	t       *testing.T
	handler http.Handler
	cookie  *http.Cookie
}

func newAPI(t *testing.T) *api {
	t.Helper()
	db, err := storage.Open(t.Context(), filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	authService := auth.NewService(storage.NewAuth(db))
	if _, err := authService.SetPassword(t.Context(), "Boss", password); err != nil {
		t.Fatal(err)
	}
	songs := song.NewService(storage.NewSongs(db))
	return &api{t: t, handler: httpapi.New(httpapi.Options{
		Songs:          songs,
		Auth:           authService,
		SSO:            sso.NewService(storage.NewSSO(db)),
		Updates:        update.NewService("v1.0.0", t.TempDir(), "", "http://127.0.0.1:1"),
		Logger:         slog.New(slog.DiscardHandler),
		Frontend:       fstest.MapFS{"index.html": {Data: []byte("<title>Songbook</title>")}},
		TrustedProxies: []netip.Prefix{netip.MustParsePrefix("192.0.2.1/32")}, // sender in httptest
	})}
}

func (a *api) do(method, path, body string, headers ...string) *httptest.ResponseRecorder {
	a.t.Helper()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	for i := 0; i < len(headers); i += 2 {
		r.Header.Set(headers[i], headers[i+1])
	}
	if a.cookie != nil {
		r.AddCookie(a.cookie)
	}
	w := httptest.NewRecorder()
	a.handler.ServeHTTP(w, r)
	return w
}

func (a *api) want(w *httptest.ResponseRecorder, status int) {
	a.t.Helper()
	if w.Code != status {
		body, _ := io.ReadAll(w.Body)
		a.t.Fatalf("got status %d, want %d: %s", w.Code, status, body)
	}
}

func (a *api) decode(w *httptest.ResponseRecorder, v any) {
	a.t.Helper()
	if err := json.Unmarshal(w.Body.Bytes(), v); err != nil {
		a.t.Fatal(err)
	}
}

const validLogin = `{"name":"Boss","password":"` + password + `"}`

func (a *api) login() {
	a.t.Helper()
	w := a.do("POST", "/api/session", validLogin)
	a.want(w, http.StatusOK)
	a.cookie = w.Result().Cookies()[0]
}

// invite lets the logged-in admin invite a member and returns their device.
func (a *api) invite(name string) *api {
	a.t.Helper()
	w := a.do("POST", "/api/invites", "")
	a.want(w, http.StatusCreated)
	var link struct{ Token string }
	a.decode(w, &link)

	member := &api{t: a.t, handler: a.handler}
	w = member.do("POST", "/api/invites/inspect", `{"token":"`+link.Token+`"}`)
	member.want(w, http.StatusOK)
	w = member.do("POST", "/api/invites/accept", `{"token":"`+link.Token+`","name":"`+name+`","password":"`+password+`"}`)
	member.want(w, http.StatusOK)
	member.cookie = w.Result().Cookies()[0]
	return member
}

var memberRoutes = []string{
	"GET /api/session", "DELETE /api/session", "GET /api/songs", "GET /api/favorites", "GET /api/tags", "GET /api/version", "GET /api/songs/1", "PUT /api/songs/1/favorite",
	"PUT /api/songs/1/arrangements/1/play-settings", "POST /api/files", "GET /api/files/1",
	"PUT /api/account/name", "PUT /api/account/profile", "PUT /api/account/password", "GET /api/account/sessions", "DELETE /api/account/sessions", "DELETE /api/account/sessions/ab",
	"POST /api/account/second-factor/proposal", "PUT /api/account/second-factor", "DELETE /api/account/second-factor", "POST /api/account/sso", "DELETE /api/account/sso",
	"GET /api/requests", "POST /api/requests", "DELETE /api/requests/1", "GET /api/unknown",
}

var adminRoutes = []string{
	"GET /api/update", "GET /api/update/latest", "POST /api/update",
	"POST /api/songs", "PUT /api/songs/1", "DELETE /api/songs/1", "PUT /api/requests/1/review",
	"GET /api/users", "DELETE /api/users/1", "POST /api/users/1/reset-link", "DELETE /api/users/1/second-factor", "POST /api/invites",
	"GET /api/sso/settings", "PUT /api/sso/settings", "DELETE /api/sso/settings",
}

func TestEverythingNeedsLogin(t *testing.T) {
	a := newAPI(t)
	for _, route := range append(memberRoutes, adminRoutes...) {
		method, path, _ := strings.Cut(route, " ")
		if w := a.do(method, path, "{}"); w.Code != http.StatusUnauthorized {
			t.Errorf("%s: status %d", route, w.Code)
		}
	}
	a.want(a.do("GET", "/", ""), http.StatusOK)
	a.want(a.do("POST", "/api/invites/inspect", `{"token":"guess"}`), http.StatusGone)
}

func TestMembersCannotUseAdminRoutes(t *testing.T) {
	a := newAPI(t)
	a.login()
	member := a.invite("Mia")
	for _, route := range adminRoutes {
		method, path, _ := strings.Cut(route, " ")
		if w := member.do(method, path, "{}"); w.Code != http.StatusForbidden {
			t.Errorf("%s: status %d", route, w.Code)
		}
	}
}

const songBody = `{"title":"Wish","artist":"","note":"","arrangements":[
	{"id":0,"name":"","instrument":"guitar","kind":"chords","content":"[C]La","key":"C","tempo":0,"capo":0}]}`

func (a *api) requestSong() string {
	a.t.Helper()
	w := a.do("POST", "/api/requests", songBody)
	a.want(w, http.StatusCreated)
	var created struct {
		ID     int64
		Status string
	}
	a.decode(w, &created)
	if created.Status != "pending" {
		a.t.Fatalf("new request is %q", created.Status)
	}
	return strconv.FormatInt(created.ID, 10)
}

func (a *api) wantInList(path, text string, want bool) {
	a.t.Helper()
	w := a.do("GET", path, "")
	a.want(w, http.StatusOK)
	if got := strings.Contains(w.Body.String(), text); got != want {
		a.t.Fatalf("%s contains %s: got %v, want %v\n%s", path, text, got, want, w.Body)
	}
}

func TestRequestIsHiddenUntilPublished(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia, tom := admin.invite("Mia"), admin.invite("Tom")
	id := mia.requestSong()

	mia.want(mia.do("GET", "/api/songs/"+id, ""), http.StatusOK)
	tom.want(tom.do("GET", "/api/songs/"+id, ""), http.StatusNotFound)
	tom.want(tom.do("DELETE", "/api/requests/"+id, ""), http.StatusNotFound)
	mia.want(mia.do("PUT", "/api/songs/"+id+"/favorite", `{"favorite":true}`), http.StatusNotFound)
	mia.wantInList("/api/songs", "Wish", false)
	admin.wantInList("/api/songs", "Wish", false)
	admin.wantInList("/api/requests", `"requestedBy":"Mia"`, true)
	tom.wantInList("/api/requests", "Wish", false)

	admin.want(admin.do("PUT", "/api/requests/"+id+"/review", `{"status":"pending","note":""}`), http.StatusUnprocessableEntity)
	admin.want(admin.do("PUT", "/api/requests/"+id+"/review", `{"status":"published","note":""}`), http.StatusNoContent)
	tom.wantInList("/api/songs", "Wish", true)
	admin.wantInList("/api/requests", "Wish", false)
	mia.wantInList("/api/requests", `"status":"published"`, true)

	// Published songs belong to the library and cannot be withdrawn.
	mia.want(mia.do("DELETE", "/api/requests/"+id, ""), http.StatusNotFound)
	admin.want(admin.do("PUT", "/api/requests/"+id+"/review", `{"status":"rejected","note":""}`), http.StatusNotFound)
}

func TestRejectedRequestShowsReasonAndCanBeWithdrawn(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia := admin.invite("Mia")
	id := mia.requestSong()
	admin.want(admin.do("PUT", "/api/requests/"+id+"/review", `{"status":"rejected","note":"duplicate"}`), http.StatusNoContent)
	mia.wantInList("/api/requests", `"reviewNote":"duplicate"`, true)
	mia.want(mia.do("DELETE", "/api/requests/"+id, ""), http.StatusNoContent)
	mia.wantInList("/api/requests", "Wish", false)
}

func TestPublishedSongSurvivesItsRequester(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia := admin.invite("Mia")
	id := mia.requestSong()
	admin.want(admin.do("PUT", "/api/requests/"+id+"/review", `{"status":"published","note":""}`), http.StatusNoContent)
	admin.want(admin.do("DELETE", "/api/users/2", ""), http.StatusNoContent)
	admin.wantInList("/api/songs", "Wish", true)
	mia.want(mia.do("GET", "/api/songs", ""), http.StatusUnauthorized)
	admin.want(admin.do("DELETE", "/api/users/1", ""), http.StatusConflict)
}

func TestSessionCookieAndLogout(t *testing.T) {
	a := newAPI(t)
	w := a.do("POST", "/api/session", validLogin, "X-Forwarded-Proto", "https")
	if c := w.Result().Cookies()[0]; !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Name != "__Host-songbook" {
		t.Fatalf("insecure cookie: %+v", c)
	}
	a.login()
	if c := a.cookie; !c.HttpOnly || c.Secure || c.Name != "songbook" {
		t.Fatalf("browsers would drop this cookie without HTTPS: %+v", c)
	}
	a.want(a.do("GET", "/api/session", ""), http.StatusOK)
	a.want(a.do("DELETE", "/api/session", ""), http.StatusNoContent)
	a.want(a.do("GET", "/api/session", ""), http.StatusUnauthorized) // the old cookie is worthless
}

func TestLockoutUsesRealClientBehindProxy(t *testing.T) {
	a := newAPI(t)
	wrong := `{"name":"Boss","password":"wrong"}`
	for i := range 5 {
		// The attacker forges the left entry, the proxy appends the real address.
		forged := "10.0.0." + string(rune('1'+i)) + ", 203.0.113.9"
		a.want(a.do("POST", "/api/session", wrong, "X-Forwarded-For", forged), http.StatusUnauthorized)
	}
	w := a.do("POST", "/api/session", validLogin, "X-Forwarded-For", "203.0.113.9")
	a.want(w, http.StatusTooManyRequests)
	if w.Header().Get("Retry-After") == "" {
		t.Error("Retry-After missing")
	}
	w = a.do("POST", "/api/session", validLogin, "X-Forwarded-For", "203.0.113.10")
	a.want(w, http.StatusOK)
}

func TestCrossSiteRequestsAreBlocked(t *testing.T) {
	a := newAPI(t)
	a.login()
	a.want(a.do("DELETE", "/api/session", "", "Sec-Fetch-Site", "cross-site"), http.StatusForbidden)
}

func TestSongLifecycle(t *testing.T) {
	a := newAPI(t)
	a.login()

	w := a.do("POST", "/api/songs", `{"title":" Tune ","artist":"Me","note":"","arrangements":[
		{"id":0,"name":"","instrument":"guitar","kind":"chords","content":"[Am]La","key":"Am","tempo":90,"capo":2}]}`)
	a.want(w, http.StatusCreated)
	var created struct {
		ID           int64
		Title        string
		Arrangements []struct{ Content string }
	}
	if err := json.Unmarshal(w.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.Title != "Tune" || created.Arrangements[0].Content != "[Am]La" {
		t.Fatalf("unexpected: %+v", created)
	}

	a.want(a.do("PUT", "/api/songs/1/favorite", `{"favorite":true}`), http.StatusNoContent)
	if w := a.do("GET", "/api/songs?favorite=true&q=tu&instrument=guitar", ""); !strings.Contains(w.Body.String(), `"title":"Tune"`) {
		t.Fatalf("favorite not found: %s", w.Body)
	}

	w = a.do("PUT", "/api/songs/1", `{"title":"","artist":"","note":"","arrangements":[]}`)
	a.want(w, http.StatusUnprocessableEntity)
	if !strings.Contains(w.Body.String(), `"field":"title"`) {
		t.Fatalf("field missing: %s", w.Body)
	}

	a.want(a.do("DELETE", "/api/songs/1", ""), http.StatusNoContent)
	a.want(a.do("GET", "/api/songs/1", ""), http.StatusNotFound)
	if w := a.do("GET", "/api/songs", ""); strings.TrimSpace(w.Body.String()) != "[]" {
		t.Fatalf("list not empty: %s", w.Body)
	}
}

func TestFavoritesAreCompleteAndPersonal(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia := admin.invite("Mia")
	admin.want(admin.do("POST", "/api/songs", songBody), http.StatusCreated)
	admin.want(admin.do("PUT", "/api/songs/1/favorite", `{"favorite":true}`), http.StatusNoContent)
	admin.wantInList("/api/favorites", "[C]La", true)
	mia.wantInList("/api/favorites", "Wish", false)
	admin.want(admin.do("DELETE", "/api/songs/1", ""), http.StatusNoContent)
	admin.wantInList("/api/favorites", "Wish", false)
}

func TestTags(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia := admin.invite("Mia")
	tagged := func(tags string) string { return strings.Replace(songBody, `"note":""`, `"note":"","tags":`+tags, 1) }
	admin.want(admin.do("POST", "/api/songs", tagged(`[" Camp  fire","camp fire","","Über"]`)), http.StatusCreated)
	mia.wantInList("/api/songs/1", `"tags":["Camp fire","Über"]`, true)
	mia.wantInList("/api/songs?tag=Camp+fire", "Wish", true)
	mia.wantInList("/api/songs?tag=Camp", "Wish", false)

	// The tags of a request stay hidden until it is published.
	mia.want(mia.do("POST", "/api/requests", tagged(`["Secret"]`)), http.StatusCreated)
	mia.wantInList("/api/tags", `["Camp fire","Über"]`, true)

	admin.want(admin.do("PUT", "/api/songs/1", tagged(`["`+strings.Repeat("x", 41)+`"]`)), http.StatusUnprocessableEntity)
	admin.want(admin.do("PUT", "/api/songs/1", songBody), http.StatusOK)
	mia.wantInList("/api/tags", "[]", true)
}

func TestMembersSeeTheVersion(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	admin.invite("Mia").wantInList("/api/version", `"version":"v1.0.0"`, true)
}

func TestUpdateNeedsSystemService(t *testing.T) {
	a := newAPI(t)
	a.login()
	a.wantInList("/api/update", `"current":"v1.0.0","supported":false`, true)
	a.want(a.do("GET", "/api/update/latest", ""), http.StatusFailedDependency)
	a.want(a.do("POST", "/api/update", ""), http.StatusConflict)
}

func TestTuningOfAnArrangement(t *testing.T) {
	a := newAPI(t)
	a.login()
	body := func(instrument, tuning string) string {
		return fmt.Sprintf(`{"title":"Tune","artist":"","note":"","arrangements":[
			{"id":0,"name":"","instrument":%q,"kind":"chords","content":"[D]La","key":"","tempo":0,"capo":0,"tuning":%q}]}`, instrument, tuning)
	}
	const dropD = "38 45 50 55 59 64"
	a.want(a.do("POST", "/api/songs", body("guitar", dropD)), http.StatusCreated)
	a.wantInList("/api/songs/1", `"tuning":"`+dropD+`"`, true)
	a.want(a.do("POST", "/api/songs", body("piano", dropD)), http.StatusCreated)
	a.wantInList("/api/songs/2", `"tuning":""`, true)
	for _, wrong := range []string{"drop D", "38", "38  45 50"} {
		a.want(a.do("POST", "/api/songs", body("guitar", wrong)), http.StatusUnprocessableEntity)
	}
}
