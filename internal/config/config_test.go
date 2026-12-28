package config

import "testing"

func TestProxiesAreOnlyTrustedWhenConfigured(t *testing.T) {
	for value, want := range map[string]int{"": 0, "10.0.0.2": 1, "10.0.0.2, 192.168.1.0/24": 2} {
		t.Setenv("SONGBOOK_TRUSTED_PROXIES", value)
		cfg, err := FromEnv()
		if err != nil || len(cfg.TrustedProxies) != want {
			t.Errorf("%q: %v, err=%v", value, cfg.TrustedProxies, err)
		}
	}
	t.Setenv("SONGBOOK_TRUSTED_PROXIES", "proxy")
	if _, err := FromEnv(); err == nil {
		t.Error("invalid address accepted")
	}
}
