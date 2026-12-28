import type { ErrorDetails } from '../api/client';
import type { Instrument, Kind } from '../api/types';
import type { GuitarTuning } from '../music/tuning';

/** German texts of the user interface. */

const instruments: Record<Instrument, string> = { guitar: 'Gitarre', piano: 'Klavier' };
const kinds: Record<Kind, string> = { chords: 'Akkorde', tab: 'Tabulatur', score: 'Noten', pages: 'Notenblatt' };

const fields: Record<string, string> = {
  title: 'Titel',
  artist: 'Künstler',
  note: 'Notiz',
  name: 'Name',
  key: 'Tonart',
  content: 'Inhalt',
  tempo: 'Tempo',
  capo: 'Capo',
  password: 'Passwort',
  tag: 'Tag',
  tags: 'Tags',
};

/** Label for a field path like "arrangements.0.tempo". */
const fieldLabel = (path = '') => fields[path.split('.').at(-1)!] ?? 'Eingabe';

/** Messages for the error codes of the API, see internal/httpapi/respond.go. */
const errors: Record<string, (e: ErrorDetails) => string> = {
  required: (e) => `${fieldLabel(e.field)}: Bitte ausfüllen.`,
  too_short: (e) => `${fieldLabel(e.field)}: Mindestens ${e.limit} Zeichen sind nötig.`,
  taken: () => 'Dieser Name ist schon vergeben.',
  too_long: (e) => e.field === 'tags' ? `Höchstens ${e.limit} Tags sind erlaubt.` : `${fieldLabel(e.field)}: Höchstens ${e.limit} Zeichen sind erlaubt.`,
  out_of_range: (e) => `${fieldLabel(e.field)}: Erlaubt sind Werte von 0 bis ${e.limit}.`,
  unknown_value: () => 'Diese Auswahl gibt es nicht. Bitte lade die Seite neu.',
  stale: () => 'Eine Version oder Datei gibt es nicht mehr. Bitte lade den Song neu.',
  locked: (e) => `Zu viele Fehlversuche. Nächster Versuch in ${Math.ceil((e.retryAfter ?? 60) / 60)} Min.`,
  too_large: () => 'Das ist zu groß. Dateien dürfen höchstens 5 MB haben.',
  wrong_credentials: () => 'Name oder Passwort stimmt nicht.',
  code_required: () => 'Bitte gib den Code aus deiner Authenticator-App ein.',
  wrong_code: () => 'Der Code stimmt nicht oder wurde schon benutzt. Warte kurz auf den nächsten.',
  wrong_password: () => 'Das aktuelle Passwort stimmt nicht.',
  second_factor_active: () => 'Der zweite Faktor ist schon eingeschaltet. Bitte lade die Seite neu.',
  forbidden: () => 'Das darf nur ein Admin.',
  admin_protected: () => 'Admin-Konten sind geschützt und lassen sich hier nicht ändern.',
  unsupported_file: () => 'Diese Datei lässt sich nicht lesen. Unterstützt werden Guitar Pro (gp3 bis gp8), MusicXML, ChordPro und Textdateien.',
  unreadable_page: () => 'Eine Datei lässt sich nicht lesen. Möglich sind Fotos, Bilder und PDFs ohne Passwort.',
  too_many_pages: (e) => `Eine Version kann höchstens ${e.limit} Seiten haben.`,
  one_file_only: () => 'Bitte wähle nur eine Datei. Mehrere auf einmal gehen nur bei Fotos und PDFs.',
  file_not_found: () => 'Die Datei zu dieser Version gibt es nicht mehr.',
  invite_invalid: () => 'Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte um einen neuen.',
  update_unsupported: () => 'Dieser Server kann sich nicht selbst aktualisieren.',
  update_check_failed: () => 'Die Suche nach Updates hat nicht geklappt. Bitte versuche es später noch einmal.',
  user_not_found: () => 'Dieses Konto gibt es nicht mehr.',
  unauthenticated: () => 'Bitte melde dich an.',
  not_configured: () =>
    'Es ist noch kein Konto eingerichtet. Führe auf dem Server „songbook set-password“ aus.',
  not_found: () => 'Diesen Song gibt es nicht.',
  not_on_device: () => 'Ohne Verbindung sind nur deine Favoriten da. Dieser Song gehört nicht dazu.',
  offline: () => 'Der Server ist nicht erreichbar. Prüfe deine Verbindung.',
};

export const de = {
  appName: 'Songbook',
  instruments,
  kinds,
  error: (e: ErrorDetails) =>
    errors[e.code]?.(e) ?? 'Etwas ist schiefgegangen. Bitte versuche es noch einmal.',
  retry: 'Erneut versuchen',
  cancel: 'Abbrechen',
  close: 'Schließen',
  backTo: (page: string) => `Zurück zu ${page}`,

  nav: { label: 'Hauptnavigation', songs: 'Songs', instrument: 'Instrument' },

  login: { name: 'Name', password: 'Passwort', submit: 'Anmelden', busy: 'Wird geprüft …', incomplete: 'Bitte gib Name und Passwort ein.',
    code: 'Code aus der Authenticator-App', codeHint: 'Dein Passwort stimmt. Jetzt fehlt noch der Code.', back: 'Zurück' },

  list: {
    search: 'Songs durchsuchen',
    searchPlaceholder: 'Titel oder Künstler',
    filter: 'Filter',
    tags: 'Tags',
    chooseTag: 'Nach Tag filtern',
    searchTags: 'Tag suchen',
    noTags: 'Kein passender Tag.',
    clearTag: (tag: string) => `Filter ${tag} entfernen`,
    favorites: 'Favoriten',
    noMatches: 'Kein Song passt zu Suche und Filter.',
    noFavorites: 'Noch keine Favoriten. Tippe unten noch einmal auf „Favoriten“, um alle Songs zu sehen, und dort auf ein Herz.',
    noSongs: 'Noch keine Songs. Lege mit dem Plus oben den ersten an.',
    noSongsForMember: 'Noch keine Songs. Mit dem Plus oben kannst du den ersten vorschlagen.',
  },

  offline: {
    banner: 'Keine Verbindung: nur deine Favoriten',
    status: {
      unsupported: () => 'Favoriten lassen sich nur speichern, wenn du die App über https:// öffnest.',
      saving: () => 'Deine Favoriten werden auf diesem Gerät gespeichert …',
      saved: (count: number) =>
        count === 0 ? 'Songs mit Herz sind auf diesem Gerät auch ohne Verbindung da.'
        : count === 1 ? '1 Favorit ist auf diesem Gerät gespeichert.'
        : `${count} Favoriten sind auf diesem Gerät gespeichert.`,
      incomplete: () => 'Noch sind nicht alle Favoriten gespeichert. Die App versucht es später erneut.',
    },
    installHint: 'Als App: Wähle im Menü deines Browsers „Zum Startbildschirm“ oder „Installieren“. Beim Abmelden werden gespeicherte Songs gelöscht.',
    nothingSaved: 'Auf diesem Gerät sind keine Favoriten gespeichert.',
  },

  instrumentMenu: {
    choose: 'Instrument auswählen',
    names: { guitar: 'Gitarre', bass: 'Bass', piano: 'Klavier', metronome: 'Metronom' },
  },
  tuner: {
    title: 'Stimmgerät',
    key: 'Taste des erkannten Tons',
    tuning: 'Stimmung',
    tunings: {
      standard: 'Standard (E A D G B E)',
      halfStepDown: 'Einen Halbton tiefer',
      dropD: 'Drop D (D A D G B E)',
      bass: 'Standard (E A D G)',
      bassFiveStrings: '5 Saiten (B E A D G)',
      bassDropD: 'Drop D (D A D G)',
      chromatic: 'Alle Töne (chromatisch)',
    },
    strings: 'Saiten',
    string: (number: number, note: string, done: boolean) => `${number}. Saite, ${note}${done ? ', gestimmt' : ''}`,
    start: 'Starten',
    stop: 'Anhalten',
    listening: 'Spiele einen einzelnen Ton.',
    verdicts: { good: 'Stimmt', low: 'Zu tief', high: 'Zu hoch' },
    cents: (cents: number, frequency: number) =>
      `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} Cent · ${frequency.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Hz`,
    errors: {
      denied: 'Das Mikrofon ist nicht freigegeben. Erlaube es in den Einstellungen deines Browsers für diese Seite.',
      insecure: 'Das Mikrofon funktioniert nur, wenn du die App über https:// öffnest.',
      missing: 'An diesem Gerät wurde kein Mikrofon gefunden.',
      failed: 'Das Mikrofon lässt sich nicht starten. Vielleicht benutzt es gerade eine andere App.',
    },
  },

  metronome: {
    title: 'Metronom',
    tempo: 'Tempo',
    unit: 'Schläge/Min.',
    /** Traditional name of a tempo. */
    marking: (tempo: number) =>
      tempo < 60 ? 'Largo'
      : tempo < 76 ? 'Adagio'
      : tempo < 108 ? 'Andante'
      : tempo < 120 ? 'Moderato'
      : tempo < 168 ? 'Allegro'
      : tempo < 200 ? 'Presto'
      : 'Prestissimo',
    slower: 'Langsamer',
    faster: 'Schneller',
    beats: 'Schläge pro Takt',
    tap: 'Tippen',
    tapHint: 'Tippe mehrmals im Takt auf „Tippen“, um das Tempo zu übernehmen.',
    start: 'Starten',
    stop: 'Anhalten',
  },

  song: {
    edit: 'Bearbeiten',
    favorite: (title: string) => `${title} als Favorit`,
    arrangements: 'Version',
    tabLabel: (instrument: string) => `${instrument} Tab`,
    pagesLabel: (instrument: string) => `${instrument} Notenblatt`,
    key: (key: string) => `Tonart ${key}`,
    capo: (fret: number) => `Capo ${fret}`,
    tempo: (bpm: number) => `${bpm} Schläge/Min.`,
    empty: 'Diese Version ist noch leer.',
  },

  play: {
    label: 'Spielhilfen',
    start: 'Mitscrollen starten',
    pause: 'Mitscrollen anhalten',
    slower: 'Langsamer scrollen',
    faster: 'Schneller scrollen',
    speed: (speed: number) => `Tempo ${speed}`,
    keyPanel: 'Transponieren und Capo',
    keyShort: 'Tonart',
    transpose: 'Tonhöhe',
    semitones: (n: number) => (n === 0 ? 'Original' : n > 0 ? `+${n}` : `−${-n}`),
    lower: 'Einen Halbton tiefer',
    higher: 'Einen Halbton höher',
    capo: 'Capo',
    capoFret: (fret: number) => (fret === 0 ? 'ohne' : `${fret}. Bund`),
    capoDown: 'Capo einen Bund tiefer',
    capoUp: 'Capo einen Bund höher',
    capoHint: 'Mit dem Capo ändern sich nur die Griffe, der Song klingt gleich hoch.',
    reset: 'Zurücksetzen',
    size: 'Schriftgröße',
    sizeShort: 'Schrift',
    sizeHint: 'Gilt für alle Songs auf diesem Gerät.',
    percent: (scale: number) => `${Math.round(scale * 100)} %`,
    smaller: 'Kleiner',
    larger: 'Größer',
    tabNotTransposed: 'Diese Tabulatur bleibt in der ursprünglichen Tonart.',
  },

  chord: {
    notes: (notes: string[]) => `Töne: ${notes.join(', ')}`,
    guitar: (name: string, frets: (number | null)[]) => `Griff für ${name}: ${frets.map((f) => f ?? 'x').join(' ')}`,
    piano: (name: string) => `Klaviertasten für ${name}`,
    noFingering: 'Dafür gibt es keinen gut spielbaren Griff.',
    unknown: 'Für diesen Akkord gibt es noch kein Griffbild.',
  },

  /** Tunings of a song. */
  tuning: {
    title: 'Stimmung',
    label: (name: GuitarTuning | undefined, strings: string[]) => {
      const names: Record<GuitarTuning, string> = {
        standard: 'Standard', dropD: 'Drop D', halfStepDown: 'Halbton tiefer', dropDb: 'Drop Db', wholeStepDown: 'Ganzton tiefer',
        dropC: 'Drop C', dadgad: 'DADGAD', openD: 'Open D', openG: 'Open G',
      };
      return `${name ? names[name] : 'Eigene Stimmung'} (${strings.join(' ')})`;
    },
  },

  score: {
    import: 'Datei importieren',
    importHint: 'Dateien: Guitar Pro, MusicXML, ChordPro oder Text. Oder gib den Song unten selbst ein.',
    noTracks: 'Diese Datei enthält keine Spur mit Noten für Gitarre oder Klavier.',
    chooseTracks: 'Spuren auswählen',
    chooseTracksHint: 'Jede ausgewählte Spur wird eine eigene Version. Versionen lassen sich später wieder entfernen.',
    chooseAll: 'Alle Spuren auswählen',
    chooseNone: 'Keine Spur auswählen',
    recommended: 'Empfohlen',
    showPreview: 'Noten ansehen',
    hidePreview: 'Noten ausblenden',
    melodyPurpose: 'Wird gesungen. Hilft der App, die Akkorde über den Text zu setzen.',
    /** What a guitar track is good for, by how it is played. */
    styles: {
      strummed: { name: 'Akkordgitarre', purpose: 'Volle Akkorde. Gut zum Begleiten und Mitsingen.' },
      picked: { name: 'Zupfgitarre', purpose: 'Gezupfte Töne, teils mit Akkorden. Gut als Begleitung, auch allein.' },
      lead: { name: 'Sologitarre', purpose: 'Melodie oder Solo. Klingt am besten zusammen mit einer Begleitung.' },
      bass: { name: 'Bass', purpose: 'Tiefe Basslinie, eher für den Bass gedacht.' },
    },
    detectChords: 'Akkorde und Songtext',
    detectChordsHint: 'Die Akkorde stehen in der Datei oder die App erkennt sie aus den Noten. Bitte prüfe sie danach.',
    lyrics: 'Songtext einfügen',
    lyricsPlaceholder: 'Eine Zeile pro Textzeile, Leerzeile zwischen Strophe und Refrain. Ohne Text entstehen nur die Akkorde.',
    writtenHint: 'Text und Akkorde standen in der Datei. Du kannst sie hier noch ändern.',
    melody: 'Gesangsmelodie',
    noMelody: 'Keine Spur',
    melodyHint: 'Anhand dieser Spur setzt die App die Akkorde über die passenden Silben.',
    noMelodyHint: 'Ohne Gesangsspur werden die Akkorde gleichmäßig verteilt und passen oft nicht genau.',
    trackNamed: (number: number, name: string) => (name ? `Spur ${number}: ${name}` : `Spur ${number}`),
    roles: { melody: 'Gesangsmelodie', guitar: 'Gitarren-Tab', piano: 'Klaviernoten' },
    trackFacts: (notes: number, first: number, last: number) => `${notes} Noten, Takt ${first} bis ${last}`,
    addTracks: (count: number) => (count > 1 ? `${count} Versionen anlegen` : 'Version anlegen'),
    source: (track: number) => `Spur ${track} der importierten Datei. Die Noten selbst lassen sich hier nicht bearbeiten.`,
    loading: 'Noten werden geladen …',
    failed: 'Die Noten lassen sich nicht darstellen.',
  },

  pages: {
    import: 'PDF oder Fotos',
    add: 'Seiten hinzufügen',
    preparing: (page: number) => `Seite ${page} wird vorbereitet …`,
    uploading: (page: number, count: number) => `Seite ${page} von ${count} wird hochgeladen …`,
    page: (page: number, count: number) => `Seite ${page} von ${count}`,
    earlier: (page: number) => `Seite ${page} nach vorne`,
    later: (page: number) => `Seite ${page} nach hinten`,
    remove: (page: number) => `Seite ${page} entfernen`,
    removeShort: 'Entfernen',
  },

  /** Headings for the parts of a song that have no label of their own. */
  sections: {
    chorus: 'Refrain',
    verse: 'Strophe',
    bridge: 'Bridge',
    intro: 'Intro',
    interlude: 'Zwischenspiel',
    outro: 'Outro',
    part: (letter: string) => `Teil ${letter}`,
  },

  editor: {
    newSong: 'Neuer Song',
    editSong: 'Song bearbeiten',
    save: 'Speichern',
    saving: 'Wird gespeichert …',
    title: 'Titel',
    artist: 'Künstler',
    note: 'Notiz',
    tags: 'Tags',
    tagsPlaceholder: 'z. B. Lagerfeuer',
    instrumentTagsHint: 'Gitarre und Klavier ergeben sich aus den Versionen des Songs.',
    knownTags: 'Vorhandene Tags',
    addTag: (tag: string) => `Tag ${tag} hinzufügen`,
    removeTag: (tag: string) => `Tag ${tag} entfernen`,
    arrangements: 'Versionen',
    arrangementsHint: 'Ein Song kann mehrere Versionen haben, z. B. für Gitarre, für Klavier oder eine leichtere zum Üben.',
    addLyrics: 'Songtext einfügen',
    addLyricsHint: 'Die App setzt die vorhandenen Akkorde über den Text. Bitte prüfe das Ergebnis vor dem Speichern.',
    insertLyrics: 'Einfügen',
    replacesChords: 'Du hast Akkorde ergänzt oder entfernt. Sie werden durch die aus der importierten Datei ersetzt.',
    addArrangement: 'Weitere Version',
    removeArrangement: 'Version entfernen',
    deleteSong: 'Song löschen',
    backToSongs: 'Zu den Songs',
    confirmDiscard: {
      title: 'Änderungen verwerfen?',
      text: 'Deine Eingaben sind noch nicht gespeichert.',
      confirm: 'Verwerfen',
    },
    confirmRemoveArrangement: (label: string) => ({
      title: `Version „${label}“ entfernen?`,
      text: 'Endgültig entfernt wird sie erst, wenn du den Song speicherst.',
      confirm: 'Entfernen',
    }),
    confirmDelete: (title: string) => ({
      title: `„${title}“ löschen?`,
      text: 'Der Song wird mit allen Versionen endgültig gelöscht.',
      confirm: 'Löschen',
    }),
    instrument: 'Instrument',
    kind: 'Art',
    arrangementName: 'Name der Version',
    arrangementNamePlaceholder: 'z. B. Einfach',
    optional: 'optional',
    key: 'Tonart',
    keyPlaceholder: 'z. B. Am',
    tempo: 'Tempo (Schläge/Min.)',
    capo: 'Capo',
    noCapo: 'ohne',
    view: 'Ansicht',
    text: 'Text',
    preview: 'Vorschau',
    content: 'Inhalt',
    tabPlaceholder: 'e|--0--2--3--|\nB|--1--3--0--|',
    chordsPlaceholder:
      'Akkorde über den Text schreiben:\n\nAm        F\nErste Zeile\n\noder in Klammern: [Am]Erste [F]Zeile',
    previewEmpty: 'Hier erscheint die Vorschau, sobald du Text eingibst.',
  },

  requests: {
    adminTitle: 'Anfragen',
    memberTitle: 'Meine Anfragen',
    create: 'Song vorschlagen',
    submit: 'Einreichen',
    explanation: 'Der Song erscheint für alle, sobald ein Admin ihn freigibt.',
    from: (name: string) => (name ? `von ${name}` : 'Konto gelöscht'),
    status: { pending: 'Wartet auf Freigabe', published: 'Freigegeben', rejected: 'Abgelehnt' },
    pending: (count: number) => `${count} offene Anfragen`,
    reviewNote: 'Begründung bei Ablehnung (optional)',
    publish: 'Freigeben',
    reject: 'Ablehnen',
    withdraw: 'Löschen',
    confirmWithdraw: (title: string) => ({
      title: `Anfrage „${title}“ löschen?`,
      text: 'Der eingereichte Song wird endgültig gelöscht.',
      confirm: 'Löschen',
    }),
    noneForAdmin: 'Keine offenen Anfragen.',
    noneForMember: 'Noch keine Anfragen. Schlage einen Song vor, der in der Sammlung fehlt.',
  },

  update: {
    title: 'Update',
    installed: (version: string) => `Installiert: ${version}`,
    available: (version: string) => `${version} ist verfügbar.`,
    upToDate: (version: string) => `Du hast die neueste Version. Zuletzt veröffentlicht: ${version}.`,
    checking: 'Suche nach Updates …',
    check: 'Erneut suchen',
    install: 'Jetzt aktualisieren',
    confirm: (version: string) => ({
      title: `Auf ${version} aktualisieren?`,
      text: 'Die Datenbank wird vorher gesichert. Songbook ist danach kurz für alle nicht erreichbar.',
      confirm: 'Aktualisieren',
    }),
    running: 'Das Update läuft …',
    runningHint: 'Das dauert meist unter einer Minute. Die Seite lädt danach von selbst neu.',
    unsupported: 'Dieser Server kann sich nicht selbst aktualisieren. Gib stattdessen in der Konsole des Containers „update“ ein.',
    failed: (version: string) => (version && version !== '-' ? `Das Update auf ${version} hat nicht geklappt.` : 'Das Update hat nicht geklappt.'),
    reasons: {
      download: 'Der Download ist fehlgeschlagen. Es wurde nichts verändert.',
      damaged: 'Die heruntergeladene Datei war beschädigt. Es wurde nichts verändert.',
      start: 'Die neue Version ist nicht gestartet. Die alte läuft wieder, mit den Daten von vor dem Update.',
      internal: 'Es wurde unterbrochen. Mehr steht im Container unter „journalctl -u songbook-update“.',
    },
  },

  users: {
    title: 'Nutzer',
    roles: { admin: 'Admin', member: 'Mitglied' },
    invite: 'Einladen',
    inviteHint: 'Schicke diesen Link der Person. Er funktioniert einmal und wird nur jetzt angezeigt.',
    reset: 'Passwort zurücksetzen',
    resetHint: (name: string) =>
      `Mit diesem Link kann ${name} ein neues Passwort wählen. Er funktioniert einmal und wird nur jetzt angezeigt.`,
    factorOff: 'Zweiten Faktor ausschalten',
    confirmFactorOff: (name: string) => ({
      title: `Zweiten Faktor von „${name}“ ausschalten?`,
      text: 'Danach reicht zum Anmelden das Passwort. Mach das nur, wenn du sicher bist, dass die Bitte wirklich von dieser Person kommt.',
      confirm: 'Ausschalten',
    }),
    delete: 'Löschen',
    confirmDelete: (name: string) => ({
      title: `Konto „${name}“ löschen?`,
      text: 'Das Konto wird endgültig gelöscht. Freigegebene Songs bleiben erhalten.',
      confirm: 'Löschen',
    }),
    link: 'Einmal-Link',
    copy: 'Kopieren',
    copied: 'Kopiert',
    share: 'Teilen',
    validUntil: (date: Date) =>
      `Gültig bis ${date.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}`,
  },

  invite: {
    title: 'Willkommen bei Songbook',
    resetTitle: (name: string) => `Neues Passwort für ${name}`,
    password: 'Passwort (mindestens 12 Zeichen)',
    submit: 'Konto anlegen',
    submitReset: 'Passwort speichern',
  },

  security: {
    title: 'Sicherheit',
    recommendation: 'Zweiter Faktor empfohlen',
    factorTitle: 'Zweiter Faktor',
    factorOn: 'Eingeschaltet',
    factorOff: 'Ausgeschaltet',
    factorOnHint: 'Beim Anmelden fragt die App zusätzlich nach einem Code aus deiner Authenticator-App.',
    factorOffHint: 'Mit einer Authenticator-App schützt du dein Konto, auch wenn jemand dein Passwort kennt.',
    setUp: 'Einrichten',
    turnOn: 'Einschalten',
    turnOff: 'Ausschalten',
    scan: 'Scanne den QR-Code mit deiner Authenticator-App oder öffne sie direkt auf diesem Gerät.',
    qrCode: 'QR-Code für die Authenticator-App',
    openApp: 'In Authenticator-App öffnen',
    typeSecret: 'Oder gib diesen Schlüssel von Hand ein:',
    devices: 'Angemeldete Geräte',
    thisDevice: 'Dieses Gerät',
    unknownDevice: 'Unbekanntes Gerät',
    lastUsed: (date: Date) => `Zuletzt benutzt am ${date.toLocaleDateString('de-DE')}`,
    logout: 'Abmelden',
    logoutDevice: (name: string) => `${name} abmelden`,
    logoutOthers: 'Alle anderen Geräte abmelden',
    passwordTitle: 'Passwort',
    currentPassword: 'Aktuelles Passwort',
    newPassword: 'Neues Passwort (mindestens 12 Zeichen)',
    passwordHint: 'Danach sind alle anderen Geräte abgemeldet.',
    changePassword: 'Passwort ändern',
    passwordChanged: 'Das Passwort ist geändert.',
  },

  account: {
    title: 'Konto',
    adminSection: 'Admin',
    deviceSection: 'Dieses Gerät',
    theme: 'Design',
    themes: { system: 'Automatisch', light: 'Hell', dark: 'Dunkel' },
    logout: 'Dieses Gerät abmelden',
    version: (version: string) => `Songbook ${version === 'dev' ? '(Entwicklungsversion)' : version}`,
  },
};
