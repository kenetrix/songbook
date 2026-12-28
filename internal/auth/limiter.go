package auth

import (
	"net/netip"
	"sync"
	"time"
)

const (
	maxFailures  = 5
	baseLockout  = 15 * time.Minute
	maxLockout   = 24 * time.Hour
	forgetAfter  = 24 * time.Hour
	globalWindow = time.Minute
	// globalLimit slows down attacks spread over many addresses.
	globalLimit = 30
)

// limiter counts attempts per key, such as an address, and in total.
// Its state lives in memory only and starts fresh after a restart.
type limiter[K comparable] struct {
	mu          sync.Mutex
	entries     map[K]*attempts
	windowStart time.Time
	windowCount int
	lastPrune   time.Time
}

type attempts struct {
	failures    int
	lockouts    int
	lockedUntil time.Time
	lastAttempt time.Time
}

func newLimiter[K comparable]() *limiter[K] {
	return &limiter[K]{entries: make(map[K]*attempts)}
}

// begin counts an attempt as failed up front, so concurrent requests cannot
// bypass the limit. If the key is locked, begin returns the remaining wait
// time and counts nothing.
func (l *limiter[K]) begin(key K, now time.Time) (wait time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.prune(now)

	e := l.entries[key]
	if e != nil && now.Before(e.lockedUntil) {
		return e.lockedUntil.Sub(now)
	}
	if now.Sub(l.windowStart) >= globalWindow {
		l.windowStart, l.windowCount = now, 0
	}
	if l.windowCount >= globalLimit {
		return l.windowStart.Add(globalWindow).Sub(now)
	}
	l.windowCount++

	if e == nil {
		e = &attempts{}
		l.entries[key] = e
	}
	e.lastAttempt = now
	e.failures++
	if e.failures >= maxFailures {
		e.lockedUntil = now.Add(min(baseLockout<<min(e.lockouts, 10), maxLockout))
		e.lockouts++
		e.failures = 0
	}
	return 0
}

// succeed forgets the failures of a key.
func (l *limiter[K]) succeed(key K) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.entries, key)
}

// prune occasionally removes old entries to keep the table small.
func (l *limiter[K]) prune(now time.Time) {
	if now.Sub(l.lastPrune) < time.Hour {
		return
	}
	l.lastPrune = now
	for key, e := range l.entries {
		if now.After(e.lockedUntil) && now.Sub(e.lastAttempt) > forgetAfter {
			delete(l.entries, key)
		}
	}
}

// clientKey groups IPv6 into /64 networks because a single connection
// usually controls an entire /64.
func clientKey(addr netip.Addr) netip.Prefix {
	addr = addr.Unmap().WithZone("")
	bits := addr.BitLen()
	if addr.Is6() {
		bits = 64
	}
	return netip.PrefixFrom(addr, bits).Masked()
}
