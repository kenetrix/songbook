// Songbook is a web app for guitar tabs, chords and piano sheet music.
package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"golang.org/x/term"

	"songbook/internal/auth"
	"songbook/internal/config"
	"songbook/internal/httpapi"
	"songbook/internal/song"
	"songbook/internal/sso"
	"songbook/internal/storage"
	"songbook/internal/update"
	"songbook/internal/validation"
	"songbook/web"
)

const usage = `Usage: songbook [command]

  serve                 start the server (default)
  set-password [name]   set a password and log out the user's devices;
                        the first account becomes admin (default: the admin)
  disable-2fa [name]    turn off a user's second factor (default: the admin)
  backup <file>         write a copy of the database, also while the server runs
  version               print the version`

// version is set when a release is built.
var version = "dev"

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "Error:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string) error {
	command := "serve"
	if len(args) > 0 {
		command = args[0]
	}
	var argument string
	if len(args) > 1 {
		argument = args[1]
	}
	var valid bool
	switch command {
	case "serve", "version":
		valid = len(args) <= 1
	case "set-password", "disable-2fa":
		valid = len(args) <= 2
	case "backup":
		valid = len(args) == 2 && argument != ""
	}
	if !valid {
		return errors.New("unknown command\n\n" + usage)
	}
	if command == "version" {
		fmt.Println(version)
		return nil
	}

	cfg, err := config.FromEnv()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(cfg.DataDir, 0o700); err != nil {
		return err
	}
	db, err := storage.Open(ctx, filepath.Join(cfg.DataDir, "songbook.db"))
	if err != nil {
		return err
	}
	defer db.Close()
	authService := auth.NewService(storage.NewAuth(db))

	if argument == "" {
		if argument, err = authService.DefaultAdmin(ctx); err != nil {
			return err
		}
	}

	switch command {
	case "set-password":
		return setPassword(ctx, authService, argument)
	case "disable-2fa":
		if err := authService.ResetSecondFactor(ctx, argument); err != nil {
			return err
		}
		fmt.Printf("Second factor of %q turned off.\n", argument)
		return nil
	case "backup":
		return storage.Backup(ctx, db, argument)
	}
	return serve(ctx, cfg, authService, sso.NewService(storage.NewSSO(db)), song.NewService(storage.NewSongs(db)))
}

func serve(ctx context.Context, cfg config.Config, authService *auth.Service, ssoService *sso.Service, songs *song.Service) error {
	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))

	configured, err := authService.IsConfigured(ctx)
	if err != nil {
		return err
	}
	if !configured {
		logger.Warn("no account set up yet, run: songbook set-password")
	}

	srv := &http.Server{
		Handler: httpapi.New(httpapi.Options{
			Songs:          songs,
			Auth:           authService,
			SSO:            ssoService,
			Updates:        update.NewService(version, cfg.DataDir, cfg.UpdateDir, update.LatestURL),
			Logger:         logger,
			Frontend:       web.Files(),
			TrustedProxies: cfg.TrustedProxies,
		}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}

	listener, err := net.Listen("tcp", cfg.Addr)
	if err != nil {
		return err
	}
	failed := make(chan error, 1)
	go func() { failed <- srv.Serve(listener) }()
	logger.Info("songbook is running", "version", version, "addr", cfg.Addr)

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	logger.Info("songbook is shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

func setPassword(ctx context.Context, authService *auth.Service, name string) error {
	password, err := readPassword()
	if err != nil {
		return err
	}
	created, err := authService.SetPassword(ctx, name, password)
	var invalid *validation.Error
	if errors.As(err, &invalid) && invalid.Code == validation.TooShort {
		return fmt.Errorf("the password needs at least %d characters", invalid.Limit)
	}
	if err != nil {
		return err
	}
	if created {
		fmt.Printf("Admin account %q created.\n", name)
	} else {
		fmt.Printf("Password of %q set. The user's devices have been logged out.\n", name)
	}
	return nil
}

// readPassword prompts twice without echo on a terminal. Without a terminal it
// reads one line, so an install script can pass the password.
func readPassword() (string, error) {
	fd := int(os.Stdin.Fd())
	if !term.IsTerminal(fd) {
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && !errors.Is(err, io.EOF) {
			return "", err
		}
		return strings.TrimRight(line, "\r\n"), nil
	}
	fmt.Printf("New password (at least %d characters): ", auth.MinPasswordLength)
	first, err := term.ReadPassword(fd)
	fmt.Println()
	if err != nil {
		return "", err
	}
	fmt.Print("Repeat password: ")
	second, err := term.ReadPassword(fd)
	fmt.Println()
	if err != nil {
		return "", err
	}
	if string(first) != string(second) {
		return "", errors.New("the passwords do not match")
	}
	return string(first), nil
}
