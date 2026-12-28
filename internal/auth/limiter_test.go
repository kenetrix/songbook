package auth

import (
	"net/netip"
	"testing"
	"time"
)

var start = time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)

func key(addr string) netip.Prefix { return clientKey(netip.MustParseAddr(addr)) }

func fail(t *testing.T, l *limiter[netip.Prefix], addr string, times int, now time.Time) {
	t.Helper()
	for i := range times {
		if wait := l.begin(key(addr), now); wait != 0 {
			t.Fatalf("attempt %d unexpectedly locked for %v", i+1, wait)
		}
	}
}

func TestLimiterLocksAfterFiveFailuresAndEscalates(t *testing.T) {
	l := newLimiter[netip.Prefix]()
	addr := key("203.0.113.5")

	fail(t, l, "203.0.113.5", 5, start)
	if wait := l.begin(addr, start); wait != 15*time.Minute {
		t.Fatalf("first lockout: %v", wait)
	}
	fail(t, l, "203.0.113.6", 1, start) // other addresses stay unaffected

	later := start.Add(15 * time.Minute)
	fail(t, l, "203.0.113.5", 5, later)
	if wait := l.begin(addr, later); wait != 30*time.Minute {
		t.Fatalf("second lockout: %v", wait)
	}
}

func TestLimiterSuccessResets(t *testing.T) {
	l := newLimiter[netip.Prefix]()
	fail(t, l, "203.0.113.5", 5, start)
	l.succeed(key("203.0.113.5"))
	fail(t, l, "203.0.113.5", 5, start)
}

func TestLimiterTreatsIPv6NetworkAsOneClient(t *testing.T) {
	l := newLimiter[netip.Prefix]()
	fail(t, l, "2001:db8:1:1::1", 5, start)
	if wait := l.begin(key("2001:db8:1:1::2"), start); wait == 0 {
		t.Fatal("same /64 should be locked")
	}
	fail(t, l, "2001:db8:1:2::1", 1, start)
}

func TestLimiterGlobalLimit(t *testing.T) {
	l := newLimiter[netip.Prefix]()
	addr := netip.MustParseAddr("198.51.100.0")
	for range globalLimit {
		addr = addr.Next()
		if wait := l.begin(clientKey(addr), start); wait != 0 {
			t.Fatal("throttled too early")
		}
	}
	if wait := l.begin(clientKey(addr.Next()), start); wait == 0 {
		t.Fatal("global limit does not apply")
	}
	if wait := l.begin(clientKey(addr.Next()), start.Add(globalWindow)); wait != 0 {
		t.Fatal("global limit does not end")
	}
}
