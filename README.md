# Songbook

Web-App für Gitarren-Tabs, Akkorde und Klaviernoten. Mobile first, für einen Admin und eingeladene Mitglieder, auf dem eigenen Server.

- [ANFORDERUNGEN.md](ANFORDERUNGEN.md): was die App können soll
- [KONZEPT.md](KONZEPT.md): Datenmodell, Bildschirme, Etappen
- [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md): Aufbau des Codes und Regeln dafür

## Voraussetzungen

Go ab 1.27 und Node.js ab 24, beides nur zum Entwickeln und Bauen.

## Entwickeln

```sh
cd web && npm install && npm run build && cd ..
go run ./cmd/songbook set-password
go run ./cmd/songbook
```

`set-password` legt beim ersten Aufruf das Admin-Konto `admin` an (anderer Name: `set-password <name>`). Weitere Personen lädt der Admin in der App unter „Konto“ → „Nutzer“ ein.

Die App läuft dann unter http://localhost:8080. Für Änderungen an der Oberfläche zusätzlich `npm run dev` in `web` starten und http://localhost:5173 öffnen. API-Anfragen gehen von dort an den Go-Server.

## Prüfen

```sh
go vet ./... && go test ./...
cd web && npm run check && npm test
```

## Installieren auf Proxmox

In der Shell des Proxmox-Hosts:

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/kenetrix/songbook/main/proxmox/ct/songbook.sh)"
```

Das Skript nutzt das Framework der [Community Scripts](https://community-scripts.org) und legt einen Debian-Container an (1 Kern, 512 MB RAM, 4 GB Platte). Am Ende stehen Adresse und Admin-Passwort da. Das Passwort liegt auch im Container in `/root/songbook.creds`. Ändere das Passwort danach in der App unter „Konto“ → „Sicherheit“.

**In der Konsole des Containers**

| Aufgabe | Befehl |
|---|---|
| Aktualisieren | `update` |
| Admin-Passwort neu setzen | `songbook set-password` |
| Zweiten Faktor ausschalten | `songbook disable-2fa` |
| Protokoll ansehen | `journalctl -u songbook` |

Vor jedem Update sichert das Skript die Datenbank nach `/var/lib/songbook/backups` (die letzten fünf). Startet die neue Version nicht, läuft danach wieder die alte mit den Daten von vorher. Gegen einen Ausfall des Hosts hilft nur das Proxmox-Backup des Containers.

**Freiwillig: Proxy eintragen.** Die App erkennt einen Reverse Proxy nicht von selbst. Im Container `SONGBOOK_TRUSTED_PROXIES=<IP des Proxys>` in `/etc/songbook/songbook.env` ergänzen und `systemctl restart songbook` ausführen.

**Neue Version veröffentlichen:** `git tag v1.2.3 && git push origin v1.2.3`. GitHub testet und baut sie dann.

## Programm bauen

Erst die Oberfläche, dann das Programm, weil es die Oberfläche einbettet:

```sh
cd web && npm run build && cd ..
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o bin/songbook ./cmd/songbook
```

`scripts/build-release.sh <version>` baut die Dateien einer Veröffentlichung nach `dist/`.

## Einstellungen

| Umgebungsvariable | Standard | Bedeutung |
|---|---|---|
| `SONGBOOK_ADDR` | `127.0.0.1:8080` | Adresse, auf der der Server lauscht |
| `SONGBOOK_DATA_DIR` | `data` | Ordner für die Datenbank |
| `SONGBOOK_TRUSTED_PROXIES` | leer | Freiwillig: IP-Adresse des Reverse Proxys. Damit gilt die Login-Sperre pro Gerät statt für alle hinter dem Proxy, und das Login-Cookie wird nur über HTTPS gesendet. |
