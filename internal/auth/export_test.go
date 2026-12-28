package auth

import "time"

// CurrentCode plays the authenticator app in tests.
func CurrentCode(secret string, now time.Time) string {
	raw, err := totpEncoding.DecodeString(secret)
	if err != nil {
		panic(err)
	}
	return totpCode(raw, now.Unix()/totpPeriod)
}
