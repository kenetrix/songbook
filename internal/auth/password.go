package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"

	"songbook/internal/validation"
)

// MinPasswordLength is strict because the app is exposed to the internet.
const MinPasswordLength = 12

// maxPasswordBytes limits the work per login attempt.
const maxPasswordBytes = 1024

// argonParams are part of the hash so they can be raised later without
// invalidating existing passwords.
type argonParams struct {
	memoryKiB uint32
	time      uint32
	threads   uint8
}

var defaultParams = argonParams{memoryKiB: 19 * 1024, time: 2, threads: 1}

const (
	saltLength = 16
	keyLength  = 32
)

var errMalformedHash = errors.New("stored password hash is malformed")

func hashPassword(password string) (string, error) {
	if utf8.RuneCountInString(password) < MinPasswordLength {
		return "", &validation.Error{Field: "password", Code: validation.TooShort, Limit: MinPasswordLength}
	}
	if len(password) > maxPasswordBytes {
		return "", &validation.Error{Field: "password", Code: validation.TooLong, Limit: maxPasswordBytes}
	}
	salt := make([]byte, saltLength)
	rand.Read(salt)
	p := defaultParams
	key := argon2.IDKey([]byte(password), salt, p.time, p.memoryKiB, p.threads, keyLength)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, p.memoryKiB, p.time, p.threads,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key)), nil
}

func verifyPassword(hash, password string) (bool, error) {
	if len(password) > maxPasswordBytes {
		return false, nil
	}
	parts := strings.Split(hash, "$")
	if len(parts) != 6 || parts[1] != "argon2id" || parts[2] != fmt.Sprintf("v=%d", argon2.Version) {
		return false, errMalformedHash
	}
	var p argonParams
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &p.memoryKiB, &p.time, &p.threads); err != nil {
		return false, errMalformedHash
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return false, errMalformedHash
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil || len(want) == 0 {
		return false, errMalformedHash
	}
	got := argon2.IDKey([]byte(password), salt, p.time, p.memoryKiB, p.threads, uint32(len(want)))
	return subtle.ConstantTimeCompare(got, want) == 1, nil
}
