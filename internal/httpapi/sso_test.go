package httpapi_test

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
)

// provider plays Pocket ID.
type provider struct {
	*httptest.Server
	subject, username string
	// change falsifies the claims of the token.
	change    func(map[string]any)
	key       *rsa.PrivateKey
	challenge string
	nonce     string
}

func newProvider(t *testing.T) *provider {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	p := &provider{key: key, subject: "abc", username: "Kim"}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		json.NewEncoder(w).Encode(map[string]any{
			"issuer": p.URL, "authorization_endpoint": p.URL + "/authorize", "token_endpoint": p.URL + "/token",
			"jwks_uri": p.URL + "/keys", "id_token_signing_alg_values_supported": []string{"RS256"}})
	})
	mux.HandleFunc("GET /keys", func(w http.ResponseWriter, _ *http.Request) {
		json.NewEncoder(w).Encode(jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: key.Public(), KeyID: "1", Algorithm: "RS256", Use: "sig"}}})
	})
	mux.HandleFunc("POST /token", func(w http.ResponseWriter, r *http.Request) {
		sum := sha256.Sum256([]byte(r.FormValue("code_verifier")))
		id, secret, _ := r.BasicAuth()
		if r.FormValue("code") != "good" || base64.RawURLEncoding.EncodeToString(sum[:]) != p.challenge ||
			id != "songbook" || secret != "geheim" {
			http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
			return
		}
		claims := map[string]any{"iss": p.URL, "sub": p.subject, "aud": "songbook", "nonce": p.nonce,
			"exp": time.Now().Add(time.Hour).Unix(), "iat": time.Now().Unix(), "preferred_username": p.username}
		if p.change != nil {
			p.change(claims)
		}
		signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: jose.JSONWebKey{Key: p.key, KeyID: "1"}}, nil)
		if err != nil {
			t.Error(err)
		}
		token, err := jwt.Signed(signer).Claims(claims).Serialize()
		if err != nil {
			t.Error(err)
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]any{"access_token": "x", "token_type": "Bearer", "id_token": token})
	})
	p.Server = httptest.NewServer(mux)
	t.Cleanup(p.Close)
	return p
}

// browser is a device that keeps all cookies.
type browser struct {
	*api
	cookies map[string]*http.Cookie
}

func newBrowser(a *api) *browser {
	b := &browser{api: &api{t: a.t, handler: a.handler}, cookies: map[string]*http.Cookie{}}
	if a.cookie != nil {
		b.cookies[a.cookie.Name] = a.cookie
	}
	return b
}

func (b *browser) send(method, path, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	for _, c := range b.cookies {
		r.AddCookie(c)
	}
	w := httptest.NewRecorder()
	b.handler.ServeHTTP(w, r)
	for _, c := range w.Result().Cookies() {
		if c.MaxAge < 0 {
			delete(b.cookies, c.Name)
		} else {
			b.cookies[c.Name] = c
		}
	}
	return w
}

// visit remembers what the provider was asked for and returns the state.
func (p *provider) visit(t *testing.T, target string) string {
	t.Helper()
	u, err := url.Parse(target)
	if err != nil || !strings.HasPrefix(target, p.URL+"/authorize?") {
		t.Fatalf("unexpected target %q", target)
	}
	q := u.Query()
	if q.Get("redirect_uri") != "https://songs.example/api/sso/callback" || q.Get("code_challenge_method") != "S256" {
		t.Fatalf("unexpected query %v", q)
	}
	p.challenge, p.nonce = q.Get("code_challenge"), q.Get("nonce")
	return q.Get("state")
}

// loginWith goes through the whole login and returns where it ends.
func (b *browser) loginWith(p *provider) string {
	b.t.Helper()
	w := b.send("GET", "/api/sso/start", "")
	b.want(w, http.StatusSeeOther)
	state := p.visit(b.t, w.Header().Get("Location"))
	return b.send("GET", "/api/sso/callback?code=good&state="+state, "").Header().Get("Location")
}

func (b *browser) linkWith(p *provider) string {
	b.t.Helper()
	w := b.send("POST", "/api/account/sso", `{"password":"`+password+`"}`)
	b.want(w, http.StatusOK)
	var out struct{ URL string }
	b.decode(w, &out)
	return b.send("GET", "/api/sso/callback?code=good&state="+p.visit(b.t, out.URL), "").Header().Get("Location")
}

func (a *api) setUpSSO(p *provider, create string) {
	a.t.Helper()
	a.want(a.do("PUT", "/api/sso/settings", `{"name":"Pocket ID","issuer":"`+p.URL+`/","clientId":"songbook","clientSecret":"geheim",
		"origin":"https://songs.example","createUsers":`+create+`}`), http.StatusOK)
}

func TestLoginThroughProvider(t *testing.T) {
	a, p := newAPI(t), newProvider(t)
	a.login()
	if got := newBrowser(&api{t: t, handler: a.handler}).send("GET", "/api/sso/start", "").Header().Get("Location"); got != "/?sso_error=sso_disabled" {
		t.Fatal(got)
	}
	a.setUpSSO(p, "false")
	if body := a.do("GET", "/api/sso/settings", "").Body.String(); strings.Contains(body, "geheim") || !strings.Contains(body, `"hasSecret":true`) {
		t.Fatal(body)
	}

	stranger := newBrowser(&api{t: t, handler: a.handler})
	if got := stranger.loginWith(p); got != "/?sso_error=sso_unknown_account" {
		t.Fatal(got)
	}
	// The same name proves nothing.
	p.username = "Boss"
	if got := stranger.loginWith(p); got != "/?sso_error=sso_unknown_account" {
		t.Fatal(got)
	}

	owner := newBrowser(a)
	owner.want(owner.send("POST", "/api/account/sso", `{"password":"wrong"}`), http.StatusForbidden)
	if got := owner.linkWith(p); got != "/#/account/security" {
		t.Fatal(got)
	}
	if body := owner.send("GET", "/api/session", "").Body.String(); !strings.Contains(body, `"linked":true`) {
		t.Fatal(body)
	}
	if got := stranger.loginWith(p); got != "/" {
		t.Fatal(got)
	}
	if body := stranger.send("GET", "/api/session", "").Body.String(); !strings.Contains(body, `"name":"Boss"`) {
		t.Fatal(body)
	}

	member := newBrowser(a.invite("Mia"))
	if got := member.linkWith(p); got != "/?sso_error=sso_account_taken#/account/security" {
		t.Fatal(got)
	}

	owner.want(owner.send("DELETE", "/api/account/sso", `{"password":"wrong"}`), http.StatusForbidden)
	owner.want(owner.send("DELETE", "/api/account/sso", `{"password":"`+password+`"}`), http.StatusNoContent)
	if got := newBrowser(&api{t: t, handler: a.handler}).loginWith(p); got != "/?sso_error=sso_unknown_account" {
		t.Fatal(got)
	}
}

func TestProviderCreatesMembers(t *testing.T) {
	a, p := newAPI(t), newProvider(t)
	a.login()
	a.setUpSSO(p, "true")
	p.username = "Boss"
	for range 2 { // The second login finds the account again.
		b := newBrowser(&api{t: t, handler: a.handler})
		if got := b.loginWith(p); got != "/" {
			t.Fatal(got)
		}
		body := b.send("GET", "/api/session", "").Body.String()
		if !strings.Contains(body, `"name":"Boss 2"`) || !strings.Contains(body, `"role":"member"`) {
			t.Fatal(body)
		}
	}
}

func TestForgedProviderAnswers(t *testing.T) {
	a, p := newAPI(t), newProvider(t)
	a.login()
	a.setUpSSO(p, "true")
	fresh := func() *browser { return newBrowser(&api{t: t, handler: a.handler}) }

	for name, change := range map[string]func(map[string]any){
		"nonce":    func(c map[string]any) { c["nonce"] = "other" },
		"audience": func(c map[string]any) { c["aud"] = "other" },
		"issuer":   func(c map[string]any) { c["iss"] = "https://other.example" },
		"expired":  func(c map[string]any) { c["exp"] = time.Now().Add(-time.Hour).Unix() },
	} {
		p.change = change
		if got := fresh().loginWith(p); got != "/?sso_error=sso_rejected" {
			t.Errorf("%s: %s", name, got)
		}
	}
	p.change = nil
	right := p.key
	p.key, _ = rsa.GenerateKey(rand.Reader, 2048)
	if got := fresh().loginWith(p); got != "/?sso_error=sso_rejected" {
		t.Errorf("key: %s", got)
	}
	p.key = right

	// Another browser must not finish the login, and the state has to match.
	b := fresh()
	state := p.visit(t, b.send("GET", "/api/sso/start", "").Header().Get("Location"))
	for _, attempt := range []struct {
		device *browser
		state  string
	}{{fresh(), state}, {b, "other"}} {
		if got := attempt.device.send("GET", "/api/sso/callback?code=good&state="+attempt.state, "").Header().Get("Location"); got != "/?sso_error=sso_expired" {
			t.Error(got)
		}
	}
	// Cancelled at the provider.
	b = fresh()
	state = p.visit(t, b.send("GET", "/api/sso/start", "").Header().Get("Location"))
	if got := b.send("GET", "/api/sso/callback?error=access_denied&state="+state, "").Header().Get("Location"); got != "/?sso_error=sso_rejected" {
		t.Error(got)
	}
}

func TestProviderSettings(t *testing.T) {
	a, p := newAPI(t), newProvider(t)
	a.login()
	save := func(issuer, origin string) int {
		return a.do("PUT", "/api/sso/settings", `{"name":"ID","issuer":"`+issuer+`","clientId":"songbook","clientSecret":"",
			"origin":"`+origin+`","createUsers":false}`).Code
	}
	const origin = "https://songs.example"
	for _, c := range []struct {
		issuer, origin string
		want           int
	}{
		{"http://id.example", origin, http.StatusUnprocessableEntity},
		{"id.example", origin, http.StatusUnprocessableEntity},
		{"", origin, http.StatusUnprocessableEntity},
		{p.URL, origin + "/path", http.StatusUnprocessableEntity},
		{p.URL + "/missing", origin, http.StatusFailedDependency},
	} {
		if got := save(c.issuer, c.origin); got != c.want {
			t.Errorf("%+v: %d", c, got)
		}
	}
	a.setUpSSO(p, "false")
	if save(p.URL, origin) != http.StatusOK { // keeps the secret
		t.Fatal("not saved")
	}
	a.wantInList("/api/sso/settings", `"hasSecret":true`, true)
	a.wantInList("/api/sso", `"startUrl":"`+origin+`/api/sso/start"`, true)
	a.want(a.do("DELETE", "/api/sso/settings", ""), http.StatusNoContent)
	a.wantInList("/api/sso", `"enabled":false`, true)
}
