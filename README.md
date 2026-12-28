# 🎸 Songbook

Dein Songbuch für Gitarre und Klavier: auf dem Handy, Tablet und PC, auf deinem eigenen Server.

| Songs | Spielen | Stimmen |
|:---:|:---:|:---:|
| <img src="docs/images/songs.png" width="240" alt="Songliste mit Suche, Filtern und Favoriten"> | <img src="docs/images/song.png" width="240" alt="Songtext mit Akkorden und Leiste zum Mitlaufen"> | <img src="docs/images/tuner.png" width="240" alt="Stimmgerät für Gitarre"> |

- 🎵 **Akkorde, Tabs und Noten:** Akkord antippen und den Griff sehen
- ▶️ **Beim Spielen:** Text läuft mit, Tonart, Capo und Schriftgröße anpassen
- 📥 **Import:** Guitar Pro, MusicXML, ChordPro, PDF und Fotos
- 🎯 **Stimmgerät und Metronom** für Gitarre, Bass und Klavier
- 📴 **Ohne Internet:** deine Favoriten sind immer dabei
- 👥 **Gemeinsam:** Leute per Link einladen, sie können Songs vorschlagen

## Installieren

In der Shell deines Proxmox-Servers:

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/kenetrix/songbook/main/proxmox/ct/songbook.sh)"
```

Am Ende stehen Adresse und Passwort da. Melde dich als `admin` an und ändere das Passwort unter **Konto → Sicherheit**.

> Stimmgerät und Offline-Favoriten brauchen HTTPS, zum Beispiel über einen Reverse Proxy.

**Als App aufs Handy:** Seite im Browser öffnen und im Menü „Zum Startbildschirm“ wählen.

## Anmelden mit Pocket ID (freiwillig)

1. In Songbook **Konto → Single Sign-on** öffnen und die Callback-URL kopieren.
2. In Pocket ID einen OIDC-Client mit dieser Callback-URL anlegen.
3. Adresse von Pocket ID, Client-ID und Client-Secret in Songbook eintragen und einschalten.
4. Unter **Konto → Sicherheit** das eigene Konto verknüpfen.

Das geht auch mit anderen Diensten, die OpenID Connect können. Die Anmeldung mit Passwort bleibt möglich.

## Hilfe

**Aktualisieren:** in der App unter **Konto → Update**. Die Datenbank wird vorher gesichert.

Diese Befehle gibst du in der Konsole des Containers ein:

| Ich möchte … | Befehl |
|---|---|
| ohne die App aktualisieren | `update` |
| ein neues Admin-Passwort setzen | `songbook set-password` |
| den zweiten Faktor ausschalten, z. B. nach Handyverlust | `songbook disable-2fa` |

<sub>[Für Entwickler](docs/ENTWICKLUNG.md)</sub>
