# Songbook: Anforderungen

Stand: 28.12.2026 · Entwurf 5 · „Songbook“ ist ein Arbeitstitel

## Ziel

Eine Web-App für dich und eingeladene Personen, die Gitarren-Tabs, Akkorde und Klaviernoten an einem Ort sammelt und beim Spielen gut lesbar anzeigt. Bedient wird sie vor allem am Handy.

## Entschieden

| Thema | Entscheidung |
|---|---|
| Nutzer | Ein Admin und eingeladene Mitglieder |
| Sammlung | Eine gemeinsame Sammlung, gepflegt vom Admin |
| Neue Songs | Mitglieder reichen Anfragen ein, der Admin gibt sie frei |
| Geräte | Android-Handy, iPhone, Tablet, PC/Laptop |
| Betrieb | Eigener Proxmox-VE-Server |
| Installation | Skript mit dem Framework der Community Scripts |
| HTTPS | Vorhandener Nginx Proxy Manager (NPM), stellt auch das Zertifikat bereit |
| Erreichbarkeit | Aus dem Internet, alles hinter Login |
| Code | Öffentliches GitHub-Repository |
| Songquellen | Selbst eingeben, Dateien importieren, PDFs/Fotos hochladen, gemeinfreie Sammlung |
| Klavier | Echtes Notensystem sowie Akkorde mit Tastenbild |
| Ordnung | Favoriten, Suche und Filter, Tags, Übungsstatus |

## Funktionen der ersten Version

### Songs verwalten
- Song anlegen, bearbeiten und löschen: Titel, Künstler, Tonart, Tempo, Capo, Tags, Quelle, eigene Notiz.
- Ein Song kann mehrere Versionen haben, z. B. Gitarrenakkorde, Tab und Klaviernoten.
- Texteingabe mit Akkorden und Text-Tabs, mit Vorschau. Eingefügter Text mit Akkordzeilen über dem Songtext wird erkannt.
- Import von ChordPro/Text, MusicXML und Guitar Pro.
- Upload von PDFs und Fotos als reine Ansicht.

### Finden
- Suche nach Titel und Künstler.
- Filter nach Instrument, Tonart, Tag, Favorit und Übungsstatus.
- Favorit mit einem Tipp setzen.
- Übungsstatus: neu, in Arbeit, sitzt. Dazu „zuletzt gespielt“.

### Spielen
- Auto-Scroll mit einstellbarem Tempo, das pro Song gespeichert wird. Das Display bleibt an.
- Transponieren in Halbtonschritten und Capo-Umrechnung.
- Akkord antippen zeigt Gitarrengriff oder Klaviertasten.
- Schriftgröße bzw. Notengröße einstellbar, dunkles Design.

### Instrument
- Stimmgerät über das Mikrofon. Der Ton wird nur auf dem Gerät ausgewertet.
- Metronom mit einstellbarem Tempo und Takt.

### Offline
- Auf dem Startbildschirm installierbar.
- Gespeichert werden nur die Favoriten, mit allen Versionen und Notenblättern. Beides braucht HTTPS.
- Favoriten sind ohne Verbindung lesbar, Stimmgerät und Metronom funktionieren weiter. Bearbeiten geht in Version 1 nur mit Verbindung.

## Was je Format möglich ist

| Format | Notensystem | Transponieren | Griffbilder |
|---|---|---|---|
| Text/ChordPro | nein | ja | ja |
| Text-Tab | nein | nein, nur Capo-Hinweis | nein |
| MusicXML | ja | nur der Text mit Akkorden | wenn Akkorde enthalten sind |
| Guitar Pro | ja, plus Tab | nur der Text mit Akkorden | wenn Akkorde enthalten sind |
| PDF/Foto | nur als Bild | nein | nein |

## Installation und Betrieb

- Ein Befehl in der Proxmox-Shell legt einen unprivilegierten Debian-LXC an und installiert die App.
- Dasselbe Skript kann die App aktualisieren. Datenbank und Uploads bleiben erhalten, vorher wird gesichert.
- Das Repository ist öffentlich, damit die Installation ohne GitHub-Token auskommt. Es enthält nur Code und Doku, keine Songs und keine Zugangsdaten.
- Admins können auch in der App unter „Konto“ → „Update“ aktualisieren. Die App selbst bekommt dafür keine zusätzlichen Rechte.
- Das Skript nutzt das Framework der Community Scripts. Menüs, Container und der Befehl `update` kommen von dort, nur die Installation der App liegt in diesem Repository.
- Der Container liefert die App im Heimnetz per HTTP auf einem festen Port aus. NPM leitet die Domain dorthin weiter und übernimmt HTTPS. Das Skript fragt nicht nach NPM und ändert dort nichts.
- Die App muss hinter dem Proxy korrekt arbeiten: Ist der Proxy eingetragen, sichert sie die Cookies für HTTPS. Für PDF- und Foto-Uploads muss das Größenlimit in App und NPM zusammenpassen.
- Datenbank und Uploads liegen in einem Verzeichnis, damit das Proxmox-Backup alles erfasst.

## Rollen und Freigabe

| | Mitglied | Admin |
|---|---|---|
| Songs ansehen und spielen | ja | ja |
| Eigene Favoriten, später eigener Übungsstatus | ja | ja |
| Song als Anfrage einreichen | ja | nicht nötig |
| Songs direkt anlegen, ändern, löschen | nein | ja |
| Anfragen prüfen, bearbeiten, freigeben, ablehnen | nein | ja |
| Nutzer einladen, löschen, Passwort zurücksetzen | nein | ja |

- Eine Anfrage sehen nur die einreichende Person und der Admin. Erst nach der Freigabe erscheint der Song für alle.
- Bei einer Ablehnung kann der Admin eine Begründung angeben.
- Ein Mitglied kann eigene Anfragen löschen, solange sie nicht freigegeben sind.
- Wird ein Konto gelöscht, bleiben seine freigegebenen Songs erhalten.

## Login und Sicherheit

- Ohne Login ist nur die Anmeldeseite sichtbar. Songs, Uploads und API sind nie öffentlich.
- Jede Person hat Name und Passwort (mindestens 12 Zeichen), gespeichert nur als Argon2id-Hash.
- Das Admin-Konto entsteht auf dem Server bei der Installation, nie über die Webseite.
- Es gibt keine offene Registrierung. Mitglieder kommen über einen Einladungslink, der einmal funktioniert und 7 Tage gilt.
- Vergessene Passwörter setzt der Admin per Einmal-Link zurück (24 Stunden gültig).
- Zweiter Faktor per Authenticator-App (TOTP), einschaltbar in den Einstellungen und empfohlen.
- Nach 5 Fehlversuchen wird die IP-Adresse 15 Minuten gesperrt, bei Wiederholung länger. Gesperrt wird die Adresse und nicht das Konto, damit Fremde niemanden gezielt aussperren können. Zusätzlich bremst ein Gesamtlimit verteilte Versuche.
- Damit die Sperre die echte Adresse trifft, lässt sich die IP von NPM eintragen. Das ist freiwillig. Ohne Eintrag gilt die Sperre für alle hinter dem Proxy gemeinsam.
- Falsche Codes sperren das Konto für weitere Codes, egal von welcher Adresse. So weit kommt nur, wer das Passwort schon kennt.
- Verliert ein Mitglied sein Handy, schaltet der Admin dessen zweiten Faktor aus. Ein Einmal-Link für ein neues Passwort umgeht den zweiten Faktor nicht.
- Geräte bleiben 90 Tage angemeldet. Unter „Konto“ → „Sicherheit“ lassen sich einzelne oder alle anderen Geräte abmelden und das Passwort ändern. Ein neues Passwort meldet alle anderen Geräte ab.
- Vergessenes Admin-Passwort und zweiter Faktor lassen sich nur über die Proxmox-Konsole zurücksetzen, nicht in der App.
- Offline gespeicherte Favoriten sind auf dem Gerät ohne erneuten Login lesbar. Abmelden löscht sie dort.
- Uploads werden nach Typ und Größe geprüft.

## Technik

- **Server:** Go, ein einziges Programm mit eingebetteter Oberfläche.
- **Datenbank:** SQLite mit Volltextsuche, im selben Prozess.
- **Oberfläche:** Svelte 5 mit TypeScript, gebaut mit Vite.
- **Noten und Tabs:** alphaTab für MusicXML und Guitar Pro. **PDF:** PDF.js, nur beim Import.
- **Ziele:** Start unter 1 Sekunde, API-Antworten im Heimnetz unter 50 ms, höchstens 50 MB RAM im Leerlauf.

## Annahmen, bitte widersprechen

1. Die Oberfläche ist nur auf Deutsch.
2. Akkorde werden international geschrieben (B und Bb statt H und B).
3. Die gemeinfreie Sammlung startet klein, mit 23 Stücken. Akkorde und Klaviersätze sind eigens dafür geschrieben. Quelle und Lizenz werden pro Stück geprüft und gespeichert. Auch bei alten Werken kann die konkrete Notenausgabe geschützt sein.

## Nicht in Version 1

- MIDI-Import, weil daraus oft schlecht lesbare Noten entstehen
- Setlisten
- Notenerkennung aus PDFs und Fotos
- Automatisches Herunterladen von Tab-Webseiten
- Noten grafisch eingeben; dafür MuseScore nutzen und MusicXML importieren
- Wiedergabe, Metronom und Stimmgerät

## Offen

- Domain bzw. Subdomain für die App
- Endgültiger Name der App
