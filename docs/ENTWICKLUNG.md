# Entwicklung

Aufbau des Codes und Regeln: [ARCHITEKTUR.md](ARCHITEKTUR.md). Was die App können soll: [ANFORDERUNGEN.md](../ANFORDERUNGEN.md) und [KONZEPT.md](../KONZEPT.md).

Gebraucht werden Go ab 1.27 und Node.js ab 24.

## Starten

```sh
cd web && npm install && npm run build && cd ..
go run ./cmd/songbook set-password
go run ./cmd/songbook
```

`set-password` legt beim ersten Aufruf das Admin-Konto `admin` an (anderer Name: `set-password <name>`). Die App läuft dann unter http://localhost:8080.

Für Änderungen an der Oberfläche zusätzlich `npm run dev` in `web` starten und http://localhost:5173 öffnen. API-Anfragen gehen von dort an den Go-Server.

## Prüfen

```sh
go vet ./... && go test ./...
cd web && npm run check && npm test
```

## Bauen und veröffentlichen

Erst die Oberfläche, dann das Programm, weil es die Oberfläche einbettet:

```sh
cd web && npm run build && cd ..
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o bin/songbook ./cmd/songbook
```

Zuerst den Tag hochladen und erst nach dem fertigen Release den Branch `main`: Die Installation lädt ihre Skripte von `main`, das Programm aber aus dem neuesten Release.

Neue Version: `git tag v1.2.3 && git push origin v1.2.3`. GitHub testet und baut sie dann mit `scripts/build-release.sh`.

## Einstellungen

| Umgebungsvariable | Standard | Bedeutung |
|---|---|---|
| `SONGBOOK_ADDR` | `127.0.0.1:8080` | Adresse, auf der der Server lauscht |
| `SONGBOOK_DATA_DIR` | `data` | Ordner für die Datenbank |
| `SONGBOOK_UPDATE_DIR` | leer | Ordner, in den der Update-Dienst sein Ergebnis schreibt. Die Installation setzt ihn, ohne ihn gibt es keinen Update-Knopf. |
| `SONGBOOK_TRUSTED_PROXIES` | leer | Freiwillig: IP-Adresse des Reverse Proxys. Damit gilt die Login-Sperre pro Gerät statt für alle hinter dem Proxy, und das Login-Cookie wird nur über HTTPS gesendet. |
