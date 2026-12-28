package update

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestIsNewer(t *testing.T) {
	for _, c := range []struct {
		version, than string
		want          bool
	}{
		{"v1.10.0", "v1.9.9", true}, {"v2.0.0", "v1.9.9", true}, {"v1.0.1", "v1.0.1", false},
		{"v1.0.0", "v1.0.1", false}, {"v1.0.1", "dev", false}, {"latest", "v1.0.0", false},
	} {
		if got := IsNewer(c.version, c.than); got != c.want {
			t.Errorf("IsNewer(%s, %s) = %v", c.version, c.than, got)
		}
	}
}

func TestLatest(t *testing.T) {
	target := "/kenetrix/songbook/releases/tag/v1.2.3"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target, http.StatusFound)
	}))
	defer server.Close()
	s := NewService("v1.0.0", t.TempDir(), "", server.URL)
	if version, err := s.Latest(t.Context()); err != nil || version != "v1.2.3" {
		t.Fatalf("version %q, err=%v", version, err)
	}
	target = "/login"
	if version, err := s.Latest(t.Context()); err == nil {
		t.Fatalf("accepted %q", version)
	}
}

func TestRequestAndResult(t *testing.T) {
	data, result := t.TempDir(), t.TempDir()
	if err := NewService("v1.0.0", data, "", "").Request(); err != ErrUnsupported {
		t.Fatalf("err=%v", err)
	}
	s := NewService("v1.0.0", data, result, "")
	want := func(phase Phase, version, reason string) {
		t.Helper()
		status, err := s.Status()
		if err != nil || !status.Supported || status.Phase != phase || status.Version != version || status.Reason != reason {
			t.Fatalf("status %+v, err=%v", status, err)
		}
	}
	want(Idle, "", "")
	if err := s.Request(); err != nil {
		t.Fatal(err)
	}
	want(Running, "", "")
	os.Remove(filepath.Join(data, requestFile))
	os.WriteFile(filepath.Join(result, statusFile), []byte("failed v1.1.0 damaged\n"), 0o600)
	want(Failed, "v1.1.0", "damaged")
}
