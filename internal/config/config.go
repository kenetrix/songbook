// Package config reads the settings from environment variables.
package config

import (
	"fmt"
	"net/netip"
	"os"
	"strings"
)

// Config holds all server settings.
type Config struct {
	// Addr is the address the server listens on.
	Addr string
	// DataDir holds all mutable data (database, later uploads).
	DataDir string
	// UpdateDir is where the system service for updates reports its results.
	// Empty if there is no such service.
	UpdateDir string
	// TrustedProxies may state the client address and HTTPS in X-Forwarded headers.
	// Without any, these headers are ignored.
	TrustedProxies []netip.Prefix
}

// FromEnv reads the configuration and rejects invalid values right away.
func FromEnv() (Config, error) {
	cfg := Config{
		Addr:    envOr("SONGBOOK_ADDR", "127.0.0.1:8080"),
		DataDir: envOr("SONGBOOK_DATA_DIR", "data"),

		UpdateDir: os.Getenv("SONGBOOK_UPDATE_DIR"),
	}

	proxies, err := parsePrefixes(os.Getenv("SONGBOOK_TRUSTED_PROXIES"))
	if err != nil {
		return Config{}, fmt.Errorf("SONGBOOK_TRUSTED_PROXIES: %w", err)
	}
	cfg.TrustedProxies = proxies
	return cfg, nil
}

// parsePrefixes reads a comma-separated list of IP addresses and CIDR networks.
func parsePrefixes(raw string) ([]netip.Prefix, error) {
	var result []netip.Prefix
	for part := range strings.SplitSeq(raw, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if prefix, err := netip.ParsePrefix(part); err == nil {
			result = append(result, prefix.Masked())
			continue
		}
		addr, err := netip.ParseAddr(part)
		if err != nil {
			return nil, fmt.Errorf("%q is neither an IP address nor a network", part)
		}
		result = append(result, netip.PrefixFrom(addr, addr.BitLen()))
	}
	return result, nil
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
