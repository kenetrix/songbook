// Package update lets an admin install a new version from within the app.
//
// The app has no rights to replace itself. It only leaves a request in its data
// directory. A separate system service (proxmox/songbook-update.path) sees the
// request, installs the latest official release and reports the result in a
// directory the app can read but not write.
package update

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// LatestURL redirects to the newest release, whose address ends with the version.
const LatestURL = "https://github.com/kenetrix/songbook/releases/latest"

const (
	requestFile = "update-requested"
	statusFile  = "status"
)

// maxDuration is the time limit in proxmox/songbook-update.service.
const maxDuration = 15 * time.Minute

// ErrUnsupported reports that nothing on this system carries out updates.
var ErrUnsupported = errors.New("updates are not possible from within the app")

// Phase tells how far an update has come.
type Phase string

const (
	Idle    Phase = "idle"
	Running Phase = "running"
	Done    Phase = "done"
	Failed  Phase = "failed"
)

// Status describes the installed version and the latest update.
type Status struct {
	Current   string
	Supported bool
	Phase     Phase
	// Version is the one the latest update was about, if known.
	Version string
	// Reason says why it failed: download, damaged, start or internal.
	Reason string
}

// Service checks for updates and requests them.
type Service struct {
	current   string
	dataDir   string
	statusDir string
	latestURL string
	client    *http.Client
}

// NewService creates the service. Without a status directory, updates are only
// possible outside the app.
func NewService(current, dataDir, statusDir, latestURL string) *Service {
	return &Service{
		current: current, dataDir: dataDir, statusDir: statusDir, latestURL: latestURL,
		client: &http.Client{
			Timeout: 10 * time.Second,
			// The address of the redirect is the answer.
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

// Current returns the version that is running.
func (s *Service) Current() string { return s.current }

// Status reads the state from the disk.
func (s *Service) Status() (Status, error) {
	status := Status{Current: s.current, Phase: Idle}
	if s.statusDir == "" {
		return status, nil
	}
	if _, err := os.Stat(s.statusDir); err != nil {
		return status, nil
	}
	status.Supported = true
	if info, err := os.Stat(s.requestPath()); err == nil {
		status.Phase = Running
		if time.Since(info.ModTime()) > maxDuration { // Nobody took care of it.
			status.Phase, status.Reason = Failed, "internal"
		}
		return status, nil
	}
	name := filepath.Join(s.statusDir, statusFile)
	text, err := os.ReadFile(name)
	if errors.Is(err, fs.ErrNotExist) {
		return status, nil
	}
	if err != nil {
		return Status{}, err
	}
	fields := append(strings.Fields(string(text)), "", "", "")
	switch phase := Phase(fields[0]); phase {
	case Running, Done, Failed:
		status.Phase, status.Version, status.Reason = phase, fields[1], fields[2]
	}
	// Without a result the update was cut off, for example by a power failure.
	if info, err := os.Stat(name); err == nil && status.Phase == Running && time.Since(info.ModTime()) > maxDuration {
		status.Phase, status.Reason = Failed, "internal"
	}
	return status, nil
}

// Latest asks for the newest version.
func (s *Service) Latest(ctx context.Context) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodHead, s.latestURL, nil)
	if err != nil {
		return "", err
	}
	res, err := s.client.Do(req)
	if err != nil {
		return "", err
	}
	res.Body.Close()
	location, err := res.Location()
	if err != nil {
		return "", fmt.Errorf("latest release: status %d", res.StatusCode)
	}
	version := path.Base(location.Path)
	if _, ok := parseVersion(version); !ok {
		return "", fmt.Errorf("latest release: unexpected version %q", version)
	}
	return version, nil
}

// Request asks the system service to install the latest version.
func (s *Service) Request() error {
	status, err := s.Status()
	if err != nil {
		return err
	}
	if !status.Supported {
		return ErrUnsupported
	}
	if status.Phase == Running {
		return nil
	}
	return os.WriteFile(s.requestPath(), nil, 0o600)
}

func (s *Service) requestPath() string { return filepath.Join(s.dataDir, requestFile) }

var versionPattern = regexp.MustCompile(`^v(\d{1,6})\.(\d{1,6})\.(\d{1,6})$`)

func parseVersion(version string) ([3]int, bool) {
	var numbers [3]int
	match := versionPattern.FindStringSubmatch(version)
	if match == nil {
		return numbers, false
	}
	for i := range numbers {
		numbers[i], _ = strconv.Atoi(match[i+1])
	}
	return numbers, true
}

// IsNewer reports whether a version is newer than the other one.
func IsNewer(version, than string) bool {
	a, ok := parseVersion(version)
	b, known := parseVersion(than)
	if !ok || !known {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return a[i] > b[i]
		}
	}
	return false
}
