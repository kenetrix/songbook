package auth

import (
	"testing"
	"time"
)

func TestTOTPMatchesRFC6238(t *testing.T) {
	secret := []byte("12345678901234567890")
	for unix, want := range map[int64]string{59: "287082", 1111111109: "081804", 1234567890: "005924", 20000000000: "353130"} {
		if got := totpCode(secret, unix/totpPeriod); got != want {
			t.Errorf("code at %d: got %s, want %s", unix, got, want)
		}
	}
}

func TestTOTPToleratesSmallClockDifferences(t *testing.T) {
	secret := newTOTPSecret()
	now := time.Unix(1_800_000_000, 0)
	step := now.Unix() / totpPeriod
	for offset, want := range map[int64]bool{-2: false, -1: true, 0: true, 1: true, 2: false} {
		if _, ok := matchTOTP(secret, totpCode(secret, step+offset), now); ok != want {
			t.Errorf("offset %d accepted: %v", offset, ok)
		}
	}
	code := totpCode(secret, step)
	if _, ok := matchTOTP(secret, " "+code[:3]+" "+code[3:], now); !ok {
		t.Error("code with spaces rejected")
	}
	if _, ok := matchTOTP(secret, "", now); ok {
		t.Error("empty code accepted")
	}
}
