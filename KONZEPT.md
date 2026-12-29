# Songbook: Datenmodell und Bildschirme

Stand: 28.12.2026 · Entwurf 1 · Grundlage: [ANFORDERUNGEN.md](ANFORDERUNGEN.md)

## Datenmodell

Ein **Song** ist das Stück selbst. Eine **Version** ist das, was du spielst. Davon gibt es feste: **Songtext**, **Akkorde** (mit Songtext) und **Tab** (Gitarre) oder **Noten** (Klavier). Dazu kommt das **Notenblatt** für PDFs und Fotos. So bleibt ein Stück ein einziger Eintrag, auch wenn du es auf beiden Instrumenten spielst.

### Song
| Feld | Bedeutung |
|---|---|
| Titel, Künstler | Titel ist Pflicht |
| Status | freigegeben, wartet auf Freigabe, abgelehnt |
| Angefragt von, Begründung | nur bei Anfragen |
| Notiz | freier Text |
| Instrumente | Gitarre, Klavier oder beides, mindestens eines |
| Tags | bis zu 20, für alle gleich, vom Admin gepflegt |
| Angelegt, geändert | automatisch |

### Version (gehört zu einem Song)
| Feld | Bedeutung |
|---|---|
| Name | z. B. „Akkorde einfach“ |
| Art | Akkorde/Text, Text-Tab, Noten (MusicXML, Guitar Pro), Notenblatt (PDF/Foto) |
| Inhalt | Text oder Datei mit Spur; beim Notenblatt die Bilder der Seiten in ihrer Reihenfolge |
| Tonart, Tempo, Capo | optional, Capo nur bei Gitarre |
| Stimmung | nur bei Gitarre, z. B. Drop D; kommt beim Import aus der Datei |
| Herkunft | Quelle, Link, Lizenz |

### Pro Person
| Feld | Gehört zu |
|---|---|
| Favorit | Song |
| Übungsstatus: neu, in Arbeit, sitzt | Version |
| Zuletzt gespielt | Version |
| Transponierung, Capo, Scrolltempo | Version |

Der Übungsstatus hängt an der Version, weil ein Stück auf der Gitarre sitzen und am Klavier noch neu sein kann. Transponieren ändert nur die Anzeige, nie das Original. Die Schriftgröße gilt pro Gerät für alle Songs, weil sie vom Bildschirm abhängt.

### Weitere Daten
- **Datei:** Originalname, Typ, Größe, Reihenfolge der Seiten.
- **Nutzer:** Name, Rolle, Passwort-Hash, später zweiter Faktor, angemeldete Geräte.
- **Einmal-Links:** Einladung oder Passwort-Reset mit Ablaufdatum.
- **Fehlversuche:** nur im Arbeitsspeicher.
- **Griffbilder:** gängige Griffe aus einer kurzen Liste, alle anderen berechnet die App.

## Bildschirme

Unten am Handy liegen die Tabs **Songs**, **Instrument** und **Konto**. Auf Tablet und PC wandert die Navigation an die Seite.

### Songs (Start)
```
┌──────────────────────────┐
│ Songs                [+] │
│ [ Suchen …            ]  │
│ (Gitarre)(Klavier)(Tags) │
├──────────────────────────┤
│ Titel                  ♥ │
│ Künstler · Gitarre · Am  │
├──────────────────────────┤
│ Titel                  ♡ │
│ Künstler · Klavier · C   │
│                          │
├──────────────────────────┤
│ Songs  Instrument  Konto │
└──────────────────────────┘
```
- Favorit direkt in der Liste setzen. Der Filter mit dem Herz neben Gitarre und Klavier zeigt nur Favoriten, ebenso ein weiterer Tipp auf den Tab „Songs“. Der Tab behält seinen Namen und zeigt dann ein Herz, die Überschrift heißt „Favoriten“. Noch ein Tipp zeigt wieder alle. Suche und Filter gelten weiter.
- Die Filter bleiben immer eine Zeile. „Tags“ öffnet alle Tags, ab zehn mit Suche. Ein gewählter Tag steht an dieser Stelle und lässt sich mit einem Tipp entfernen.
- Gitarre und Klavier wirken wie Pflicht-Tags: Sie ergeben sich aus den Versionen, von denen jeder Song mindestens eine hat. Von Hand vergeben lassen sie sich nicht.
- Der Plus-Knopf oben auf der Songs-Seite legt einen neuen Song an, bei Mitgliedern schlägt er einen vor. Er bietet Texteingabe, Dateiimport und PDF/Foto-Upload.

### Spielansicht
```
┌──────────────────────────┐
│ ‹  Titel            ♥  ⋮ │
├──────────────────────────┤
│  Am        F             │
│  Songtext …              │
│  C         G             │
│  Songtext …              │
├──────────────────────────┤
│ [▶] [− 5 +]     [♯♭][Aa] │
└──────────────────────────┘
```
- Die Leiste unten bleibt immer sichtbar: Mitscrollen, Scrolltempo in 20 Stufen, Transponieren mit Capo, Schriftgröße.
- Beim Mitscrollen bleibt das Display an. Von Hand scrollen geht jederzeit, danach läuft es von dort weiter.
- **Tonhöhe** ändert, wie hoch der Song klingt. **Capo** ändert nur die Griffe, der Klang bleibt gleich. Beides gibt es für Text mit Akkorden, Capo nur bei Gitarre. Tabs und Noten lassen sich nicht transponieren.
- **Stimmung:** Weicht sie vom Standard ab, steht sie auffällig über Tabs und Akkorden. Die Griffbilder werden für diese Stimmung berechnet und nennen die Saiten.
- Akkord antippen öffnet unten das Griffbild bzw. die Klaviertasten. Ist der Song für beide Instrumente, schaltet man dort um; die App merkt sich die Wahl. Bei einem Capo zeigt das Klavier den klingenden Akkord.
- Bei mehreren Versionen steht oben ein Umschalter: Songtext, Akkorde, Tab, Noten, Notenblatt. Jede gibt es höchstens einmal. Enthält eine mehrere Spuren (oder Varianten der Akkorde), wählt man sie darunter. Songs öffnen mit den Akkorden. Der Songtext entsteht aus den Akkorden, solange niemand einen eigenen anlegt.
- Das Instrument bestimmt die Ansicht importierter Dateien: Gitarre zeigt Tabs, Klavier Noten. Einen Umschalter gibt es nicht.
- Getippte Songs zeigen bei beiden Instrumenten Text mit Akkorden, beim Klavier mit Tastenbild statt Griffbild. Text-Tabs gibt es nur für Gitarre.
- Notensystem: Zeilen brechen passend zur Bildschirmbreite um, Querformat zeigt mehr Takte.

### Weitere Bildschirme
- **Instrument:** Ein Tipp auf den Tab öffnet vier runde Knöpfe: Gitarre, Bass, Klavier, Metronom. Die ersten drei öffnen das passende Stimmgerät. Beim Verlassen gehen Mikrofon und Klick aus.
  - Stimmgerät: füllt genau einen Bildschirm, alles wächst bis zu einer natürlichen Größe mit; unten links die Stimmung, rechts daneben der Startknopf; Rundskala mit Zeiger, Farbe je nach Abweichung, gestimmte Saiten bekommen einen Haken; erkennt die Saite selbst, je drei Stimmungen für Gitarre und Bass und „Alle Töne“; beim Klavier zeigt eine Tastatur den erkannten Ton; Kammerton 440 Hz.
  - Metronom: schwingendes Pendel und nummerierte Schläge; 30 bis 240 Schläge/Min., 2 bis 6 Schläge pro Takt, Tempo durch Tippen.
- **Bearbeiten:** Oben beim Titel wählt man „Gitarre“, „Klavier“ oder beides, mindestens eines. Tabs bringen „Gitarre“ mit, Noten „Klavier“. Darunter folgt die Auswahl der Version, dann in einem Rahmen die gewählte Spur. Beide lassen sich getrennt entfernen. Vorhandene und fehlende Versionen stehen in einer Reihe: „+ Songtext“, „+ Akkorde“ und „+ Tab“ legen eine neue an. Songtext und Akkorde beginnen dabei mit dem Text, den der Song schon hat. Abbrechen und Speichern liegen immer sichtbar am unteren Rand; am Handy Umschalter Text/Vorschau, am PC beides nebeneinander. Hat eine Version nur Akkorde, lässt sich der Songtext nachträglich einfügen.
- **Import:** Ein Knopf für alles, ob Guitar Pro, MusicXML, Text, PDF oder Fotos; die App erkennt die Art. Sie beschreibt jede Spur (Akkordgitarre, Zupfgitarre, Sologitarre, Bass, Klavier, Gesang), empfiehlt eine und zeigt auf Wunsch die ersten Takte. Der Dialog ist nach den Versionen gegliedert, die entstehen: „Akkorde“, „Tab“ mit allen Gitarrenspuren, „Noten“ mit allen Klavierspuren. Alle Gitarrenspuren sind vorausgewählt, die empfohlene öffnet sich zuerst. Weitere Spuren lassen sich später beim Bearbeiten aus derselben Datei holen.
  Ablauf: Datei wählen, erkannte Angaben prüfen, auf Wunsch Songtext einfügen (die App setzt die Akkorde darüber), speichern. Stehen Text und Akkorde schon in der Datei, übernimmt die App sie. ChordPro- und Textdateien füllen Titel, Künstler, Tonart, Tempo und Capo aus.
- **Notenblätter:** Fotos aufnehmen oder PDFs wählen, Seiten sortieren, ergänzen, entfernen; höchstens 50 Seiten je Version. Beim Spielen erscheinen sie wie der Rest der App: Bleistift auf Papier oder Kreide auf der Tafel, schiefe Seiten werden gerade gedreht, leere Ränder und Seitenzahlen fallen weg. „Original“ zeigt sie unverändert.
- **Anfragen:** Mitglieder sehen ihre eigenen mit Status, der Admin alle offenen. Die Zahl offener Anfragen steht beim Admin am Tab „Konto“.
- **Nutzer (nur Admin):** einladen, Passwort zurücksetzen, löschen.
- **Einladung:** Name und Passwort wählen, danach direkt angemeldet.
- **Aussehen:** Hell wirkt die App wie Bleistift auf Papier: gekörnter Hintergrund, graphitgraue Schrift, leicht ungleichmäßige Ecken. Orange hebt hervor, was gewählt oder wichtig ist. Dunkel wirkt sie wie Kreide auf einer Schultafel: tafelgrün mit feinem Kreidestaub, Kreideweiß und orange Kreide. Rot steht nur für Fehler und Löschen.
- **Konto:** eigene Anfragen (Mitglieder), Design hell/dunkel, Export, Abmelden und die Seiten **Benutzername** (zum Anmelden), **Sicherheit** mit zweitem Faktor und Passwort und **Angemeldete Geräte**. Oben stehen Anzeigename, Rolle und ein Titel zum Spaß aus einer Auswahl von zehn (z. B. „Rockstar“); ein Tipp auf den Anzeigenamen macht ihn an Ort und Stelle änderbar (so sehen einen andere; leer gilt der Benutzername). Unter **Sicherheit** lässt sich das Konto mit Pocket ID verknüpfen. Admins haben hier zusätzlich die Sektion **Admin** mit Anfragen, Nutzern, Single Sign-on und Update. Unten steht für alle die installierte Version.
- **Zurück:** Songs und Unterseiten haben oben eine feste Leiste mit Pfeil. Von einem Song geht es an dieselbe Stelle der Liste zurück, Suche und Filter bleiben erhalten.
- **Login:** Name und Passwort, danach bei Bedarf der Code. Ist Single Sign-on eingerichtet, gibt es zusätzlich den Knopf „Mit Pocket ID anmelden“.

## Reihenfolge der Umsetzung

1. **Grundgerüst:** Login, Songs mit Akkorden/Text, Liste, Suche, Favoriten, Nutzer, Anfragen mit Freigabe. *Umgesetzt.*
2. **Spielen:** Auto-Scroll, Transponieren/Capo, Schriftgröße, Griffbilder. *Umgesetzt.*
3. **Installation:** Proxmox-Skript und Update, damit die App früh auf echten Geräten läuft. Vorher kommen zweiter Faktor und Geräteliste, weil die App dann im Internet steht. *Umgesetzt, auf echtem Proxmox noch nicht getestet.*
4. **Noten und Dateien:** Guitar Pro, MusicXML, ChordPro/Text, PDF/Foto. *Umgesetzt, ohne Ton.*
5. **Offline** (nur Favoriten) und Installation auf dem Startbildschirm. *Umgesetzt, auf echten Handys noch nicht getestet.*
6. **Ergänzungen:** Tags, Update-Knopf, Übungsstatus, Export. *Die ersten beiden sind umgesetzt, Übungsstatus und Export fehlen noch.*
