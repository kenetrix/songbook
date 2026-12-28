package httpapi_test

import (
	"net/http"
	"testing"
)

func TestPlaySettingsBelongToOneUser(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia := admin.invite("Mia")
	admin.want(admin.do("POST", "/api/songs", songBody), http.StatusCreated)
	const path = "/api/songs/1/arrangements/1/play-settings"

	mia.want(mia.do("PUT", path, `{"transpose":-3,"capo":0,"scrollSpeed":7}`), http.StatusNoContent)
	mia.wantInList("/api/songs/1", `"playSettings":{"1":{"transpose":-3,"capo":0,"scrollSpeed":7}}`, true)
	admin.wantInList("/api/songs/1", `"playSettings":{}`, true)

	// Saving again replaces everything, and an edited song keeps the settings.
	mia.want(mia.do("PUT", path, `{"transpose":2,"capo":null,"scrollSpeed":0}`), http.StatusNoContent)
	admin.want(admin.do("PUT", "/api/songs/1", `{"title":"New","artist":"","note":"","arrangements":[
		{"id":1,"name":"","instrument":"guitar","kind":"chords","content":"[G]La","key":"","tempo":0,"capo":0}]}`), http.StatusOK)
	mia.wantInList("/api/songs/1", `"playSettings":{"1":{"transpose":2,"capo":null,"scrollSpeed":0}}`, true)

	for _, body := range []string{
		`{"transpose":12,"capo":null,"scrollSpeed":0}`,
		`{"transpose":-12,"capo":null,"scrollSpeed":0}`,
		`{"transpose":0,"capo":13,"scrollSpeed":0}`,
		`{"transpose":0,"capo":null,"scrollSpeed":21}`,
	} {
		mia.want(mia.do("PUT", path, body), http.StatusUnprocessableEntity)
	}
	mia.want(mia.do("PUT", "/api/songs/1/arrangements/99/play-settings", `{}`), http.StatusNotFound)
	admin.want(admin.do("DELETE", "/api/songs/1", ""), http.StatusNoContent)
}

func TestPlaySettingsRespectVisibility(t *testing.T) {
	admin := newAPI(t)
	admin.login()
	mia, tom := admin.invite("Mia"), admin.invite("Tom")
	path := "/api/songs/" + mia.requestSong() + "/arrangements/1/play-settings"
	mia.want(mia.do("PUT", path, `{}`), http.StatusNoContent)
	tom.want(tom.do("PUT", path, `{}`), http.StatusNotFound)
}
