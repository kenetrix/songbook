package httpapi_test

import (
	"net/http"
	"strings"
	"testing"
)

func TestOwnAccount(t *testing.T) {
	a := newAPI(t)
	a.login()
	a.wantInList("/api/session", `"secondFactor":false`, true)

	var proposal struct{ Secret, URI string }
	w := a.do("POST", "/api/account/second-factor/proposal", "")
	a.want(w, http.StatusOK)
	a.decode(w, &proposal)
	if !strings.HasPrefix(proposal.URI, "otpauth://totp/Songbook:Boss?secret="+proposal.Secret) {
		t.Fatalf("unexpected URI %s", proposal.URI)
	}
	a.want(a.do("PUT", "/api/account/second-factor",
		`{"secret":"`+proposal.Secret+`","password":"`+password+`","code":"x"}`), http.StatusForbidden)

	other := &api{t: t, handler: a.handler}
	other.login()
	var sessions []struct {
		ID      string
		Current bool
	}
	w = a.do("GET", "/api/account/sessions", "")
	a.want(w, http.StatusOK)
	a.decode(w, &sessions)
	if len(sessions) != 2 || sessions[0].Current == sessions[1].Current {
		t.Fatalf("unexpected sessions: %+v", sessions)
	}

	a.want(a.do("PUT", "/api/account/password", `{"current":"wrong","password":"another long password"}`), http.StatusForbidden)
	a.want(a.do("PUT", "/api/account/password", `{"current":"`+password+`","password":"short"}`), http.StatusUnprocessableEntity)
	a.want(a.do("PUT", "/api/account/password", `{"current":"`+password+`","password":"another long password"}`), http.StatusNoContent)
	a.want(a.do("GET", "/api/session", ""), http.StatusOK)
	other.want(other.do("GET", "/api/session", ""), http.StatusUnauthorized)
}

func TestChangeName(t *testing.T) {
	a := newAPI(t)
	a.login()
	member := a.invite("Mia")
	for body, want := range map[string]int{
		`{"name":" boss "}`: http.StatusUnprocessableEntity, // names differ in more than case
		`{"name":"  "}`:     http.StatusUnprocessableEntity,
		`{"name":"` + strings.Repeat("x", 51) + `"}`: http.StatusUnprocessableEntity,
		`{"name":"mia"}`: http.StatusOK, // the own name in another spelling
	} {
		member.want(member.do("PUT", "/api/account/name", body), want)
	}
	a.want(a.do("PUT", "/api/account/name", `{"name":" Ken "}`), http.StatusOK)
	a.wantInList("/api/session", `"name":"Ken"`, true)
	a.want(a.do("POST", "/api/session", validLogin), http.StatusUnauthorized)
	a.want(a.do("POST", "/api/session", `{"name":"ken","password":"`+password+`"}`), http.StatusOK)
}

func TestChangeProfile(t *testing.T) {
	a := newAPI(t)
	a.login()
	for _, body := range []string{
		`{"displayName":"` + strings.Repeat("x", 51) + `"}`,
		`{"title":"king"}`,
	} {
		a.want(a.do("PUT", "/api/account/profile", body), http.StatusUnprocessableEntity)
	}
	a.want(a.do("PUT", "/api/account/profile", `{"displayName":" Ken M. ","title":"rockstar"}`), http.StatusOK)
	a.wantInList("/api/session", `"displayName":"Ken M.","title":"rockstar"`, true)
	a.want(a.do("POST", "/api/session", `{"name":"Ken M.","password":"`+password+`"}`), http.StatusUnauthorized) // only for others to see
	a.want(a.do("PUT", "/api/account/profile", `{"displayName":"Boss","title":""}`), http.StatusOK)
	a.wantInList("/api/session", `"displayName":"","title":""`, true) // the same as the name
}
