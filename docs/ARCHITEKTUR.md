# Architektur

Ein Go-Programm liefert API und Oberfläche aus und speichert in SQLite. Zur Laufzeit braucht es sonst nichts.

## Sprache

- **Code ist zu 100 % englisch:** Bezeichner, Kommentare, Fehlermeldungen, Logs, Befehle, Tests und Adressen.
- **Deutsche App-Texte** stehen nur in `web/src/lib/i18n/de.ts`. Komponenten verwenden sie über `t`, nie als festen Text.
- **Der Server schickt Fehlercodes** (`code`, dazu `field`, `limit`, `retryAfter`). Die Oberfläche macht daraus die deutsche Meldung.
- Ausnahme sind Testdaten, die Umlaute brauchen, z. B. für die deutsche Sortierung.

## Server

| Ordner | Aufgabe | Darf kennen |
|---|---|---|
| `cmd/songbook` | Startet das Programm und verbindet die Teile | alles |
| `internal/validation` | gemeinsamer Fehlertyp für ungültige Eingaben | nichts Eigenes |
| `internal/song` | Fachlogik für Songs und Anfragen | `validation` |
| `internal/auth` | Nutzer, Rollen, Einladungen, Sitzungen, Sperre nach Fehlversuchen | `validation` |
| `internal/sso` | Anmeldung über einen OpenID-Connect-Anbieter wie Pocket ID | `auth`, `validation` |
| `internal/storage` | SQLite: Migrationen und SQL | `song`, `auth`, `sso`, `validation` |
| `internal/httpapi` | Routen, JSON, Cookies, Rechte, Fehlerantworten | `song`, `auth`, `sso`, `update`, `validation` |
| `internal/update` | sucht nach neuen Versionen und fordert Updates an | nichts Eigenes |
| `internal/config` | Umgebungsvariablen | nichts Eigenes |
| `web` | Quellcode der Oberfläche, wird eingebettet | nichts Eigenes |

Die Fachlogik legt fest, was sie von einem Speicher braucht (`Repository`), und `storage` erfüllt es. Deshalb steht SQL nur in `storage` und HTTP nur in `httpapi`.

### Regeln
- **Neue Funktion:** Regel in `song` oder `auth`, SQL in `storage`, dann Route in `httpapi`.
- **Fehler:** Fachlogik gibt eigene Fehlertypen zurück. Nur `writeError` in `httpapi/respond.go` übersetzt sie in Statuscodes und Fehlercodes. Neue Codes bekommen einen Text in `de.ts`.
- **Datenbank ändern:** neue Datei in `storage/migrations` mit der nächsten Nummer. Veröffentlichte Migrationen nie ändern. Vor einer Migration legt das Programm eine Sicherung an (`songbook.db.v1.bak`).
- **Neue API-Route:** kommt in `server.go` in den Block `private` und ist damit hinter dem Login. Admin-Routen verwenden `adminOnly` statt `handle`. Neue Routen in `memberRoutes` oder `adminRoutes` in `api_test.go` eintragen.
- **Rechte:** Rollen prüft `httpapi`, die Sichtbarkeit einzelner Songs prüft `song`. Die Oberfläche blendet nur aus.

## Oberfläche

| Ordner in `web/src` | Aufgabe |
|---|---|
| `lib/api` | einziger Zugang zum Server |
| `lib/i18n` | alle sichtbaren Texte |
| `lib/music` | Akkorde und Songtext lesen; reines TypeScript mit Tests, ohne Svelte |
| `lib/offline` | Kopie der Favoriten auf dem Gerät |
| `lib/state` | Sitzung, Navigation, Anfragen, Filter der Liste |
| `components` | wiederverwendbare Bausteine |
| `pages` | je Bildschirm eine Datei |

Songtext wird so gespeichert, wie er eingegeben wurde. `parseSheet` macht daraus beim Anzeigen ein Zeilenmodell. `transposeSheet` verschiebt die Akkorde in diesem Modell; der erste Akkord entscheidet, ob Kreuze oder Bes geschrieben werden.

**Stimmung:** Jede Gitarrenversion speichert die Tonhöhen der leeren Saiten (`arrangements.tuning`), leer heißt Standard. Namen, Notennamen und die Auswahl für importierte Akkorde stehen in `lib/music/tuning.ts`. Bei älteren Importen fehlt die Angabe, dann liest die Tab-Ansicht sie aus der Datei.

**Spieleinstellungen:** Transponierung, Capo und Scrolltempo speichert der Server pro Person und Version (`play_settings`). Sie kommen mit dem Song und werden kurz nach jeder Änderung gespeichert (`lib/state/playsettings.svelte.ts`). Ein leeres Capo heißt „wie im Song“, so wirken spätere Korrekturen weiter. Die Schriftgröße liegt nur im Browser. Das Display wach halten (`lib/wakelock.ts`) erlauben Browser nur über HTTPS oder auf localhost.

**Akkorde:** `theory.ts` erklärt einen Akkordnamen (Töne, Basston), `guitar.ts` und `piano.ts` machen daraus Griffe und Tasten. Bekannte Griffe stehen in einer kurzen Liste, alle anderen werden berechnet. Tests prüfen für jeden Griff, ob seine Töne zum Akkord passen. `detect.ts` schätzt beim Guitar-Pro-Import Akkorde aus den Noten; das Ergebnis ist normaler, änderbarer Text. `roles.ts` erkennt an Namen und Noten, welche Spur gesungen wird und welche zu Gitarre oder Klavier gehört. Fügt man beim Import einen Songtext ein, ordnet `lyrics.ts` jede Zeile den Tönen der Gesangsspur zu (Silbenzahl und Pausen) und setzt die Akkorde darüber. `addlyrics.ts` holt das für Versionen nach, die nur Akkorde haben: Die Guitar-Pro-Datei des Songs liefert den Zeitpunkt, die Akkordnamen kommen aus dem Text, damit Korrekturen erhalten bleiben. Ohne Datei werden die Akkorde gleichmäßig verteilt. `structure.ts` benennt Strophe, Refrain und Bridge nach dem, was sich wiederholt; Überschriften aus der Datei oder vom Nutzer haben Vorrang.

**Stimmgerät und Metronom:** Die Berechnung steht ohne Browser-Audio und mit Tests in `lib/music/pitch.ts` (YIN-Verfahren) und `lib/music/tempo.ts`. Mikrofon und Klick steuern `lib/state/tuner.svelte.ts` und `metronome.svelte.ts`. Vor der Erkennung lassen Filter nur den Tonbereich des Instruments durch, und ein neuer Ton zählt erst nach zwei gleichen Messungen. So reicht auch eine E-Gitarre ohne Verstärker, ohne dass Rauschen die Anzeige auslöst. Klicks werden auf der Uhr der Audioausgabe vorausgeplant, weil Timer zu ungenau sind. Das Mikrofon erlauben Browser nur über HTTPS oder auf localhost.

**Keine Browser-Popups:** Rückfragen laufen über `dialog.confirm(…)` aus `lib/state/dialog.svelte.ts`, nie über `confirm` oder `alert`. Formulare tragen `novalidate`, Fehler erscheinen in der Seite. Ungespeicherte Eingaben übersteht der Editor beim Neuladen als Entwurf im Browser-Tab.

**Offline:** Drei Teile greifen ineinander. `service-worker.js` hält die Dateien der App bereit und liefert gespeicherte Notendateien aus; die Dateiliste ergänzt der Build (`vite.config.ts`). Ausgeliefert wird er als `sw.mjs`: Dateien auf `.js` speichert der Nginx Proxy Manager mit „Cache Assets“ zwischen, dann bliebe die alte Version aktiv. Eine neue Version wird auch gesucht, wenn die App aus dem Hintergrund zurückkommt, und gilt sofort; die Dateien der vorigen bleiben für noch offene Seiten liegen. `lib/state/offline.svelte.ts` holt die kompletten Favoriten mit einem Abruf (`GET /api/favorites`) und speichert sie samt Dateien: beim Start, nach jeder Änderung und spätestens nach zehn Minuten Pause. `lib/library.ts` entscheidet, ob Songs vom Server oder vom Gerät kommen; Seiten lesen Songs deshalb nur darüber. `connection.offline` gilt auch, wenn der Proxy 502 bis 504 meldet, den Zugriff von außerhalb des Heimnetzes mit 403 ablehnt oder der Server nicht rechtzeitig antwortet. Die Sitzung prüft dann alle 15 Sekunden, ob er zurück ist. Abmelden oder eine beendete Sitzung löscht die Kopie. Im Entwicklungsmodus (`npm run dev`) gibt es keinen Service Worker.

**Import:** `lib/importing.ts` erkennt, was eine gewählte Datei ist. `musicxml.ts` ergänzt, was alphaTab bei MusicXML weglässt (Worttrennung, übliche Akkordnamen), `writtenlyrics.ts` schreibt Text und Akkorde aus der Datei als Songtext, `textfile.ts` liest ChordPro und Textdateien. Steht derselbe Text zusätzlich in der Beschreibung der Datei, liefert `reference.ts` daraus Zeilen und ganze Wörter. Ebenso gleicht es eingefügten Songtext mit den Silben der Datei ab; ohne Silben wird nach der Melodie geschätzt. `headings.ts` benennt die Abschnitte: nach den Namen in der Datei, wenn sie zu den Textblöcken passen, sonst nach Wiederholungen im Text, Songtitel und Akkorden (`structure.ts`).

**Anordnen:** `arrange.ts` liest Songtext mit Akkorden als Zeilen, in denen jeder Akkord eine feste Stelle im Text hat, und schreibt sie wieder zurück. So wandern Akkorde beim Umbrechen und Verbinden mit. `ArrangeSheet.svelte` ist die Ansicht dazu. Gespeichert wird weiterhin nur der Text. Die App schreibt Akkorde immer in Klammern vor die Silbe; `inlineChords` stellt Importe, eingefügte Texte und ältere Songs beim Öffnen im Editor darauf um.

**Noten:** Nur `lib/music/score.ts` kennt alphaTab. Das Modul ist groß und wird deshalb ausschließlich mit `import('…/score')` geladen, wenn ein Stück es braucht. So bleibt der Start schnell. Tests erzeugen ihre Notendateien selbst, geschützte Songs gehören nicht ins Projekt.

## Entscheidungen

- **Go statt Node:** schneller Start, wenig RAM, eine Datei zum Ausliefern.
- **SQLite ohne CGO** (`modernc.org/sqlite`): lässt sich unter Windows direkt für Linux bauen.
- **Kein Web-Framework:** Router und Schutz vor fremden Seiten (CSRF) stecken in der Standardbibliothek.
- **Song als Ganzes speichern:** Ein Song wird mit allen Versionen in einer Transaktion geschrieben. Es gibt keine halb gespeicherten Songs.
- **Anfrage ist ein Song mit Status:** Bei der Freigabe ändert sich nur der Status. Es wird nichts kopiert.
- **Notendateien in der Datenbank:** Eine Sicherung umfasst so immer alles. Hochgeladen wird vor dem Speichern des Songs, höchstens 5 MB. Dateien ohne Song werden nach 24 Stunden beim nächsten Hochladen gelöscht.
- **Ein Eintrag je Spur:** Mehrere Einträge können auf dieselbe Datei zeigen. So gelten Name, Stimmung und Spieleinstellungen pro Spur. Erst die Anzeige fasst sie zu festen Versionen zusammen (`lib/labels.ts`): Akkorde, Tab, Noten, Notenblatt. Der Songtext ist eine Ansicht der Akkorde (`plainLyrics` in `lib/music/sheet.ts`), außer der Song hat einen eigenen Eintrag der Art `lyrics`.
- **Instrumente gehören zum Song:** Sie stehen in `song_instruments`. Tabs und Spuren aus Dateien ergänzen ihr Instrument beim Speichern selbst (`internal/song/validate.go`). Nur bei Spuren zählt das Instrument des Eintrags, denn es entscheidet zwischen Tab und Noten.
- **Dateirechte folgen dem Song:** Eine Datei sehen Admins, wer sie hochgeladen hat und alle, die einen Song damit sehen dürfen.
- **Seiten sind immer Bilder:** `lib/pages.ts` verkleinert Fotos und wandelt PDFs beim Import im Browser um (WebP, in Safari JPEG). So braucht das Anzeigen keine PDF-Bibliothek, und Aufnahmeort und -zeit eines Fotos werden nicht gespeichert. Das Original-PDF bleibt nicht erhalten. `lib/pdf.ts` ist das einzige Modul, das PDF.js kennt. `PageView.svelte` färbt die Seiten erst beim Anzeigen per CSS um, gespeichert bleibt das importierte Bild; `lib/pagelook.ts` misst dafür, wie hell das Papier eines Fotos ist wie schief die Notenlinien liegen und wo auf der Seite Noten stehen.
- **Dateien mit ETag statt `no-store`:** Browser behalten die Seiten, fragen aber jedes Mal, ob sie noch erlaubt sind.
- **Server prüft nur den Dateityp:** Den Inhalt liest erst der Browser.
- **Inline-Styles erlaubt:** alphaTab braucht sie zum Zeichnen. Skripte bleiben auf eigene Dateien beschränkt.
- **Einladungstoken hinter dem #:** So steht er nicht in den Protokollen von NPM. Gespeichert wird nur sein Hash.
- **Sperre nur im Arbeitsspeicher:** Fehlversuche werden nach einem Neustart vergessen. Dafür schreibt ein Angreifer nichts in die Datenbank.
- **Zweiter Faktor (TOTP) ohne Bibliothek:** Der Algorithmus ist kurz und mit den Beispielwerten aus RFC 6238 getestet. Jeder Code gilt nur einmal. Das Geheimnis steht unverschlüsselt in der Datenbank, denn ein Schlüssel läge auf demselben Server.
- **Eigene Sperre für Codes:** Sie zählt pro Konto statt pro Adresse, damit ein Angreifer mit bekanntem Passwort nicht von vielen Adressen aus raten kann.
- **Single Sign-on (OpenID Connect):** `internal/sso` klärt mit `go-oidc`, wer jemand ist; `internal/auth` entscheidet, was das hier bedeutet. Der Ablauf nutzt PKCE, State und Nonce und steckt in einem signierten Cookie, der Server merkt sich also nichts.
- **Konten werden nie über den Namen verknüpft:** Namen kann man sich beim Anbieter oft selbst aussuchen. Es zählen nur Aussteller und Subject, und zum Verknüpfen ist das Passwort nötig. Neue Konten entstehen nur, wenn der Admin das einschaltet, und immer als Mitglied.
- **Zweiter Faktor beim Single Sign-on:** Dafür ist der Anbieter zuständig, die App fragt keinen eigenen Code ab.
- **Adresse der App wird gespeichert:** Der Server kennt seine öffentliche Adresse hinter dem Proxy nicht sicher. Die Admin-Seite schlägt die des Browsers vor.
- **Admin-Login nur auf dem Server zurücksetzbar:** Sonst könnte eine gestohlene Admin-Sitzung das Konto übernehmen.
- **Installation über die Community Scripts:** `proxmox/ct/songbook.sh` läuft auf dem Host und startet auch das Update, `proxmox/install/songbook-install.sh` läuft im neuen Container. Beide lädt das Framework direkt vom Branch `main`. Änderungen dort gelten also sofort, nicht erst mit der nächsten Version.
- **Update ohne Rechte für die App:** Der Knopf legt nur die leere Datei `update-requested` im Datenordner ab. `songbook-update.path` bemerkt sie und startet `songbook-update.sh` als root. Es übernimmt keine Angaben aus der App, sondern lädt immer das neueste Release. Das Ergebnis steht in `/var/lib/songbook-update`, wo die App nur lesen darf. Im Datenordner arbeitet das Skript mit den Rechten der App, damit untergeschobene Links nichts anrichten. Startet die neue Version nicht, kommen altes Programm und alte Datenbank zurück. `update` in der Konsole nutzt dasselbe Skript.
- **Spalte `songs.collection_id`:** ungenutzt. Sie kennzeichnet Songs, die in einer frühen Fassung aus der inzwischen entfernten freien Sammlung übernommen wurden.
- **Keine Proxy-Erkennung:** Angaben eines Proxys zählen nur, wenn seine Adresse in `SONGBOOK_TRUSTED_PROXIES` steht.
- **Gesamtlimit beim Login:** 30 Versuche pro Minute über alle Adressen. Bei einem verteilten Angriff kann das auch neue Anmeldungen kurz verzögern; angemeldete Geräte sind nicht betroffen.
