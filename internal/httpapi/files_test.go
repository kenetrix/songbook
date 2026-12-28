package httpapi_test

import (
	"bytes"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"songbook/internal/song"
)

const guitarProFile = "\x18FICHIER GUITAR PRO v3.00 test"

func (a *api) upload(data string) *httptest.ResponseRecorder {
	a.t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("file", "test.gp3")
	if err != nil {
		a.t.Fatal(err)
	}
	part.Write([]byte(data))
	form.Close()
	return a.do("POST", "/api/files", body.String(), "Content-Type", form.FormDataContentType())
}

func songWithFile(id int64) string {
	return fmt.Sprintf(`{"title":"Riff","artist":"","note":"","arrangements":[
		{"id":0,"name":"Lead","instrument":"guitar","kind":"score","content":"ignored","key":"","tempo":80,"capo":0,"fileId":%d,"track":2}]}`, id)
}

func TestFileFollowsTheVisibilityOfItsSong(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia, tom := admin.invite("Mia"), admin.invite("Tom")

	w := mia.upload(guitarProFile)
	mia.want(w, http.StatusCreated)
	var file struct{ ID int64 }
	mia.decode(w, &file)
	path := fmt.Sprintf("/api/files/%d", file.ID)

	w = mia.do("GET", path, "")
	mia.want(w, http.StatusOK)
	if w.Body.String() != guitarProFile {
		t.Fatalf("file changed: %q", w.Body)
	}
	tom.want(tom.do("GET", path, ""), http.StatusNotFound)
	// A request must not give access to the file of somebody else.
	tom.want(tom.do("POST", "/api/requests", songWithFile(file.ID)), http.StatusUnprocessableEntity)

	w = mia.do("POST", "/api/requests", songWithFile(file.ID))
	mia.want(w, http.StatusCreated)
	var created struct {
		ID           int64
		Arrangements []struct {
			Content string
			FileID  int64
			Track   int
		}
	}
	mia.decode(w, &created)
	if a := created.Arrangements[0]; a.FileID != file.ID || a.Track != 2 || a.Content != "" {
		t.Fatalf("unexpected arrangement: %+v", a)
	}
	tom.want(tom.do("GET", path, ""), http.StatusNotFound)
	admin.want(admin.do("GET", path, ""), http.StatusOK)

	review := fmt.Sprintf("/api/requests/%d/review", created.ID)
	admin.want(admin.do("PUT", review, `{"status":"published","note":""}`), http.StatusNoContent)
	tom.want(tom.do("GET", path, ""), http.StatusOK)
}

func (a *api) uploadID(data string) int64 {
	a.t.Helper()
	w := a.upload(data)
	a.want(w, http.StatusCreated)
	var file struct{ ID int64 }
	a.decode(w, &file)
	return file.ID
}

func TestPagesKeepTheirOrderAndFollowTheSong(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia, tom := admin.invite("Mia"), admin.invite("Tom")
	const jpeg = "\xff\xd8\xff\xe0 test"
	first, second := mia.uploadID(jpeg), mia.uploadID(jpeg)

	body := func(id int64, pages string) string {
		return fmt.Sprintf(`{"title":"Etude","artist":"","note":"","arrangements":[
			{"id":%d,"name":"","instrument":"piano","kind":"pages","content":"ignored","key":"","tempo":0,"capo":2,"fileId":0,"track":0,"pages":%s}]}`, id, pages)
	}
	mia.want(mia.do("POST", "/api/requests", body(0, "[]")), http.StatusUnprocessableEntity)
	tom.want(tom.do("POST", "/api/requests", body(0, fmt.Sprintf("[%d]", first))), http.StatusUnprocessableEntity)

	type created struct {
		ID           int64
		Arrangements []struct {
			ID      int64
			Content string
			Capo    int
			Pages   []int64
		}
	}
	var song created
	w := mia.do("POST", "/api/requests", body(0, fmt.Sprintf("[%d,%d]", second, first)))
	mia.want(w, http.StatusCreated)
	mia.decode(w, &song)
	if a := song.Arrangements[0]; !slices.Equal(a.Pages, []int64{second, first}) || a.Content != "" || a.Capo != 0 {
		t.Fatalf("unexpected arrangement: %+v", a)
	}

	path := fmt.Sprintf("/api/files/%d", first)
	tom.want(tom.do("GET", path, ""), http.StatusNotFound)
	admin.want(admin.do("PUT", fmt.Sprintf("/api/requests/%d/review", song.ID), `{"status":"published","note":""}`), http.StatusNoContent)
	w = tom.do("GET", path, "")
	tom.want(w, http.StatusOK)
	if got := w.Header().Get("Content-Type"); got != "image/jpeg" {
		t.Fatalf("content type %q", got)
	}
	tom.want(tom.do("GET", path, "", "If-None-Match", w.Header().Get("ETag")), http.StatusNotModified)

	w = admin.do("PUT", fmt.Sprintf("/api/songs/%d", song.ID), body(song.Arrangements[0].ID, fmt.Sprintf("[%d]", first)))
	admin.want(w, http.StatusOK)
	song = created{}
	admin.decode(w, &song)
	if got := song.Arrangements[0].Pages; !slices.Equal(got, []int64{first}) {
		t.Fatalf("unexpected pages: %v", got)
	}
}

func TestUploadedXMLIsNeverServedAsSuch(t *testing.T) {
	a := newAPI(t)
	a.login()
	id := a.uploadID(`<?xml version="1.0"?><score-partwise version="4.0"/>`)
	w := a.do("GET", fmt.Sprintf("/api/files/%d", id), "")
	a.want(w, http.StatusOK)
	if got := w.Header().Get("Content-Type"); got != "application/octet-stream" {
		t.Fatalf("content type %q", got)
	}
}

func TestUploadRejectsOtherFiles(t *testing.T) {
	a := newAPI(t)
	a.login()
	w := a.upload("<html>")
	a.want(w, http.StatusUnprocessableEntity)
	if !strings.Contains(w.Body.String(), "unsupported_file") {
		t.Fatalf("unexpected: %s", w.Body)
	}
	a.want(a.upload(guitarProFile+strings.Repeat("x", song.MaxFileSize+100<<10)), http.StatusRequestEntityTooLarge)
	a.want(a.do("POST", "/api/files", "{}"), http.StatusBadRequest)
	a.want(a.do("POST", "/api/songs", songWithFile(0)), http.StatusUnprocessableEntity)
	a.want(a.do("POST", "/api/songs", songWithFile(99)), http.StatusUnprocessableEntity)
}
