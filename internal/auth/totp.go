package auth

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/subtle"
	"encoding/base32"
	"encoding/binary"
	"fmt"
	"net/url"
	"strings"
	"time"
)

// Time-based one-time passwords as in RFC 6238, with the only parameters that
// all authenticator apps support.
const (
	totpIssuer       = "Songbook"
	totpPeriod       = 30 // seconds
	totpDigits       = 6
	totpSecretLength = 20
	// totpTolerance is the number of steps a clock may be off.
	totpTolerance = 1
)

var totpEncoding = base32.StdEncoding.WithPadding(base32.NoPadding)

func newTOTPSecret() []byte {
	secret := make([]byte, totpSecretLength)
	rand.Read(secret)
	return secret
}

// totpURI is what authenticator apps read from the QR code.
func totpURI(userName string, secret []byte) string {
	u := url.URL{Scheme: "otpauth", Host: "totp", Path: "/" + totpIssuer + ":" + userName}
	u.RawQuery = "secret=" + totpEncoding.EncodeToString(secret) + "&issuer=" + totpIssuer
	return u.String()
}

func totpCode(secret []byte, step int64) string {
	mac := hmac.New(sha1.New, secret)
	binary.Write(mac, binary.BigEndian, step)
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0xf
	number := binary.BigEndian.Uint32(sum[offset:]) & 0x7fffffff
	return fmt.Sprintf("%0*d", totpDigits, number%1_000_000)
}

// matchTOTP returns the time step to which the code belongs.
func matchTOTP(secret []byte, code string, now time.Time) (step int64, ok bool) {
	code = strings.Join(strings.Fields(code), "") // Apps show it as "123 456".
	current := now.Unix() / totpPeriod
	for candidate := current - totpTolerance; candidate <= current+totpTolerance; candidate++ {
		if subtle.ConstantTimeCompare([]byte(totpCode(secret, candidate)), []byte(code)) == 1 {
			step, ok = candidate, true
		}
	}
	return step, ok
}
