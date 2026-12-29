<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ArrangementFields from '../components/ArrangementFields.svelte';
  import Icon from '../components/Icon.svelte';
  import LyricsDialog from '../components/LyricsDialog.svelte';
  import TagField from '../components/TagField.svelte';
  import TrackDialog from '../components/TrackDialog.svelte';
  import TrackPicker from '../components/TrackPicker.svelte';
  import VersionPicker from '../components/VersionPicker.svelte';
  import { ApiError, messageOf } from '../lib/api/client';
  import { downloadFile, uploadFile } from '../lib/api/files';
  import { requestSong } from '../lib/api/requests';
  import { createSong, deleteSong, getSong, listTags, updateSong } from '../lib/api/songs';
  import type { Arrangement, Instrument, Kind, SongInput } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { parseScore, readImport } from '../lib/importing';
  import { hasTrack, versionsOf } from '../lib/labels';
  import { addLyrics, hasOnlyChords } from '../lib/music/addlyrics';
  import { inlineChords } from '../lib/music/arrange';
  import { chordSheet } from '../lib/music/detect';
  import { lyricsSheet } from '../lib/music/lyrics';
  import { lyricsText } from '../lib/music/sheet';
  import type { ChordOptions, ScoreInfo, TrackInfo } from '../lib/music/score';
  import type { TextSong } from '../lib/music/textfile';
  import { formatTuning, mainTuning } from '../lib/music/tuning';
  import { requiredInstruments, sortedInstruments } from '../lib/tags';
  import { isPageFile, MAX_PAGES } from '../lib/pages';
  import { dialog, type Question } from '../lib/state/dialog.svelte';
  import { requests } from '../lib/state/requests.svelte';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  /** Without an id a new song is created. Members submit it as a request. */
  let { id }: { id?: number } = $props();

  const newArrangement = (): Arrangement => ({
    id: 0, name: '', instrument: 'guitar', kind: 'chords', content: '', key: '', tempo: 0, capo: 0, tuning: '',
    fileId: 0, track: 0, pages: [],
  });

  const isBlank = (a: Arrangement) => a.id === 0 && !a.name && !a.content.trim() && !a.fileId && !a.pages.length;

  const parent = $derived(id === undefined ? paths.songs : paths.song(id));
  const asRequest = $derived(id === undefined && !session.isAdmin);
  const heading = $derived(
    asRequest ? t.requests.create : id === undefined ? t.editor.newSong : t.editor.editSong,
  );

  let form = $state<SongInput>();
  let selected = $state(0);
  const versions = $derived(versionsOf(form?.arrangements ?? []));
  const version = $derived(versions.find((v) => hasTrack(v, selected)));
  const isScore = $derived(form?.arrangements[selected]?.kind === 'score');
  /** Whether the version consists of tracks, which then have names. */
  const hasTracks = $derived(isScore || (version?.tracks.length ?? 0) > 1);
  const trackLabel = $derived(version?.tracks.find(({ index }) => index === selected)?.label ?? '');
  const required = $derived(sortedInstruments(requiredInstruments(form?.arrangements ?? [])));
  const instruments = $derived(sortedInstruments([...(form?.instruments ?? []), ...required]));
  /** Set once the user has chosen the instruments, so that an import does not change them. */
  let hasChosenInstruments = false;
  let tagField = $state<TagField>();
  let knownTags = $state.raw<string[]>([]);
  // Only suggestions, so a failure may go unnoticed.
  listTags().then((tags) => (knownTags = tags), () => {});
  let error = $state('');
  let busy = $state(false);
  /** A file whose tracks are being chosen. It is either new or already stored. */
  let imported = $state.raw<{ file: File | number; data: Uint8Array; score: ScoreInfo }>();
  /** Set while lyrics are being added, with the file of the chords if there is one. */
  let addingLyrics = $state.raw<{ score?: ScoreInfo }>();
  let fileInput = $state<HTMLInputElement>();
  /** Adds pages to the selected arrangement. */
  let pageInput = $state<HTMLInputElement>();
  /** What a longer import is doing. */
  let progress = $state('');
  let savedState = '';
  /** Set once the input has been saved or deliberately discarded. */
  let finished = false;

  const isDirty = () => !finished && form !== undefined && JSON.stringify(form) !== savedState;

  const guard = {
    isActive: isDirty,
    async confirm() {
      finished = await dialog.confirm(t.editor.confirmDiscard);
      return finished;
    },
  };
  router.guard = guard;

  // Unsaved input survives a reload or an expired session as a draft in this tab.
  // The key is fixed on purpose: when the session ends, the user is already gone.
  const draftKey = untrack(() => `draft-${session.user?.id}-${id ?? 'new'}`);
  function keepDraft() {
    if (isDirty()) sessionStorage.setItem(draftKey, JSON.stringify(form));
  }
  onDestroy(() => {
    keepDraft();
    if (router.guard === guard) router.guard = undefined;
  });

  function open(input: SongInput) {
    savedState = JSON.stringify(input);
    const draft = sessionStorage.getItem(draftKey);
    sessionStorage.removeItem(draftKey);
    form = draft ? { ...input, ...(JSON.parse(draft) as SongInput) } : input;
  }

  async function load() {
    if (id === undefined) {
      open({ title: '', artist: '', note: '', tags: [], instruments: ['guitar'], arrangements: [newArrangement()] });
      return;
    }
    try {
      const { title, artist, note, tags, instruments, arrangements } = await getSong(id);
      // Older songs may still have their chords above the lyrics.
      const converted = arrangements.map((a) => (a.kind === 'chords' ? { ...a, content: inlineChords(a.content) } : a));
      open({ title, artist, note, tags, instruments, arrangements: converted });
    } catch (e) {
      error = messageOf(e);
    }
  }
  load();

  /** Runs an action and then changes the page without asking. */
  async function runAndLeave(action: () => Promise<string>) {
    busy = true;
    error = '';
    try {
      const target = await action();
      finished = true;
      router.back(target);
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    tagField?.commit();
    const input = { ...$state.snapshot(form)!, instruments };
    runAndLeave(async () => {
      if (asRequest) {
        await requestSong(input);
        return paths.requests;
      }
      const song = id === undefined ? await createSong(input) : await updateSong(id, input);
      return paths.song(song.id);
    });
  }

  async function remove(songId: number) {
    if (!(await dialog.confirm(t.editor.confirmDelete(form!.title)))) return;
    runAndLeave(async () => {
      await deleteSong(songId);
      await requests.load(); // The song may have been a pending request.
      return paths.songs;
    });
  }

  function toggleInstrument(name: Instrument) {
    hasChosenInstruments = true;
    const others = instruments.filter((other) => other !== name);
    if (!instruments.includes(name)) form!.instruments = [...others, name];
    // There is always at least one.
    else if (others.length && !required.includes(name)) form!.instruments = others;
  }

  /** Changes the preset instrument of a song that is still empty to that of an import. */
  function presetInstrument(name: Instrument) {
    if (!hasChosenInstruments && form!.arrangements.every(isBlank)) form!.instruments = [name];
  }

  /** What can be entered by hand and the song does not have yet. */
  const missing = $derived((['lyrics', 'chords', 'tab'] as const).filter((type) => !versions.some((v) => v.type === type)));

  /** Adds an arrangement to fill in. Lyrics and chords start with the text that the song already has. */
  function addArrangement(kind: Kind) {
    const { arrangements } = form!;
    const source = arrangements.find((a) => a.kind === { lyrics: 'chords', chords: 'lyrics' }[kind as string]);
    const added = { ...newArrangement(), kind, content: source ? lyricsText(source.content) : '' };
    // A song opens with its first arrangement, which should be the chords.
    if (kind === 'chords') insertArrangements([], { title: '', artist: '' }, [added]);
    else insertArrangements([added], { title: '', artist: '' });
  }

  /** The file of the song, which knows when the chords change and where the voice sings. */
  const scoreFileId = $derived(form?.arrangements.find((a) => a.fileId)?.fileId);
  const canAddLyrics = $derived.by(() => {
    const current = form?.arrangements[selected];
    if (current?.kind !== 'chords') return false;
    return hasOnlyChords(current.content) || (scoreFileId !== undefined && !current.content.trim());
  });

  async function startLyrics() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      addingLyrics = { score: scoreFileId ? await parseScore(await downloadFile(scoreFileId)) : undefined };
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  function insertLyrics(lyrics: string, melody?: number) {
    const score = addingLyrics?.score;
    addingLyrics = undefined;
    const current = form!.arrangements[selected]!;
    current.content = addLyrics(current.content, lyrics, score && { bars: score.bars, melody, syllables: score.syllables }, form!.title);
  }

  async function readFiles(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    if (!files.length) return;
    input.value = ''; // The same file can be chosen again.
    const extend = input === pageInput;
    busy = true;
    error = '';
    try {
      if (extend && !files.every(isPageFile)) throw new ApiError({ code: 'unreadable_page' });
      const result = await readImport(files, (page) => (progress = t.pages.preparing(page)));
      if (result.type === 'pages') await addPages(result.pages, files[0]!, extend);
      else if (result.type === 'text') addText(result.song);
      else if (result.score.tracks.length) imported = result;
      else error = t.score.noTracks;
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
      progress = '';
    }
  }

  /**
   * Adds arrangements and fills in what is still empty. Those in front come
   * before the existing ones. The first of the new ones is shown.
   */
  function insertArrangements(added: Arrangement[], { title, artist }: { title: string; artist: string }, front: Arrangement[] = []) {
    form!.title ||= title;
    form!.artist ||= artist;
    // The empty arrangement of a new song has served its purpose.
    const kept = form!.arrangements.filter((a) => !isBlank(a));
    selected = front.length ? 0 : kept.length;
    form!.arrangements = [...front, ...kept, ...added];
  }

  function addText({ title, artist, ...sheet }: TextSong) {
    insertArrangements([{ ...newArrangement(), ...sheet }], { title, artist });
  }

  async function addPages(images: Blob[], source: File, extend: boolean) {
    const current = extend ? form!.arrangements[selected] : undefined;
    if ((current?.pages.length ?? 0) + images.length > MAX_PAGES) {
      throw new ApiError({ code: 'too_many_pages', limit: MAX_PAGES });
    }
    const pages: number[] = [];
    for (const [i, image] of images.entries()) {
      progress = t.pages.uploading(i + 1, images.length);
      pages.push(await uploadFile(new File([image], source.name, { type: image.type })));
    }
    if (current) current.pages = [...current.pages, ...pages];
    else {
      presetInstrument('piano');
      insertArrangements([{ ...newArrangement(), kind: 'pages', pages }], { title: '', artist: '' });
    }
  }

  function chordText({ bars, syllables, title }: ScoreInfo, { lyrics, melody }: ChordOptions): string {
    return lyrics.trim() ? lyricsSheet(bars, lyrics, { melody, syllables, title }) : chordSheet(bars, melody);
  }

  /** Offers the tracks of a stored file that the song does not have yet. */
  async function chooseMoreTracks() {
    const { fileId } = form!.arrangements[selected]!;
    busy = true;
    error = '';
    try {
      const data = await downloadFile(fileId);
      const score = await parseScore(data);
      const used = form!.arrangements.filter((a) => a.fileId === fileId).map((a) => a.track);
      const tracks = score.tracks.filter(({ index }) => !used.includes(index));
      if (tracks.length) imported = { file: fileId, data, score: { ...score, tracks } };
      else error = t.score.noMoreTracks;
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  /** Uploads a new file and adds one arrangement per chosen track, optionally one with the chords first. */
  async function addTracks(tracks: TrackInfo[], options?: ChordOptions) {
    const { file, score } = imported!;
    imported = undefined;
    busy = true;
    error = '';
    try {
      const fileId = typeof file === 'number' ? file : tracks.length ? await uploadFile(file) : 0;
      const added = tracks.map(({ name, instrument, capo, tuning, index }): Arrangement => ({
        ...newArrangement(), kind: 'score', name, instrument, capo, tuning: formatTuning(tuning), fileId, track: index, tempo: score.tempo,
      }));
      // Chords come first, because the first arrangement is the one that opens.
      presetInstrument((tracks.length ? tracks : score.tracks).some(({ instrument }) => instrument === 'guitar') ? 'guitar' : 'piano');
      const chords = options
        ? [{ ...newArrangement(), content: chordText(score, options), tempo: score.tempo, tuning: mainTuning(score.tracks, options.melody) }]
        : [];
      insertArrangements(added, score, chords);
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  /** Removes the arrangements at some positions and then shows the one that was at another. */
  async function removeArrangements(removed: number[], next: number, question: Question) {
    if (!(await dialog.confirm(question))) return;
    form!.arrangements = form!.arrangements.filter((_, i) => !removed.includes(i));
    selected = next - removed.filter((position) => position < next).length;
  }

  function removeVersion() {
    const next = versions.find((other) => other !== version)!.tracks[0]!.index;
    removeArrangements(version!.tracks.map(({ index }) => index), next, t.editor.confirmRemoveVersion(version!.type));
  }

  function removeTrack() {
    const next = version!.tracks.find(({ index }) => index !== selected)!.index;
    removeArrangements([selected], next, t.editor.confirmRemoveTrack(version!.type, trackLabel));
  }
</script>

<svelte:window onpagehide={keepDraft} />

{#snippet importButton()}
  <button type="button" class="button" disabled={busy} onclick={() => fileInput!.click()}>
    <Icon name="upload" />{t.score.import}
  </button>
{/snippet}

<main class="page">
  {#if form}
    <form novalidate onsubmit={save}>
      <h1>{heading}</h1>
      {#if asRequest}<p class="muted">{t.requests.explanation}</p>{/if}

      <!-- Without "accept", because phones do not know these file types and would gray them out. -->
      <input type="file" hidden multiple bind:this={fileInput} onchange={(e) => readFiles(e.currentTarget)} />
      <!-- Here "accept" makes phones offer the camera and the photos. -->
      <input
        type="file" hidden multiple accept="image/*,application/pdf" bind:this={pageInput}
        onchange={(e) => readFiles(e.currentTarget)}
      />
      {#if id === undefined}
        <!-- First, because the import fills in the fields below. -->
        <div class="import">
          {@render importButton()}
          <p class="muted">{t.score.importHint}</p>
        </div>
      {/if}

      <div class="pair">
        <label>{t.editor.title} <input bind:value={form.title} required maxlength="200" /></label>
        <label>{t.editor.artist} <input bind:value={form.artist} maxlength="200" /></label>
      </div>
      <div class="instruments" role="group" aria-labelledby="instruments-title">
        <span id="instruments-title">{t.editor.instrument}</span>
        {#each Object.entries(t.instruments) as [name, label] (name)}
          <button
            type="button" class="button" aria-pressed={instruments.includes(name as Instrument)}
            aria-disabled={required.includes(name as Instrument)} onclick={() => toggleInstrument(name as Instrument)}
          >
            <Icon name={name as Instrument} />{label}
          </button>
        {/each}
        {#if required.length}<p class="muted">{t.editor.requiredInstruments(required)}</p>{/if}
      </div>

      <section aria-labelledby="arrangements-title">
        <div class="heading">
          <h2 id="arrangements-title">{t.editor.arrangements}</h2>
          {#if id !== undefined}{@render importButton()}{/if}
        </div>
        <p class="muted">{t.editor.arrangementsHint}</p>
        <VersionPicker {versions} current={version} {selected} onchoose={(_, position) => (selected = position)}>
          {#each missing as type (type)}
            <button type="button" class="button add" aria-label={t.editor.addVersion(type)} onclick={() => addArrangement(type)}>
              <Icon name="plus" />{t.versions[type]}
            </button>
          {/each}
        </VersionPicker>
      </section>

      {#if version}
        <section class="version" aria-label={t.editor.version(version.type)}>
          <p class="muted">{t.editor.versionHints[version.type]}</p>
          <TrackPicker {version} bind:selected />
          {#if isScore}
            <button type="button" class="button start" disabled={busy} onclick={chooseMoreTracks}><Icon name="plus" />{t.score.addMoreTracks}</button>
          {/if}
          <!-- What belongs to one track only stands in a frame. -->
          <div class={['fields', { track: hasTracks }]}>
            {#if hasTracks}<h3>{t.editor.track(version.type, trackLabel)}</h3>{/if}
            {#key form.arrangements[selected]}
              <ArrangementFields
                bind:arrangement={form.arrangements[selected]!} {instruments} named={hasTracks}
                onaddlyrics={canAddLyrics ? startLyrics : undefined} onaddpages={() => pageInput!.click()} {busy}
              />
            {/key}
            {#if version.tracks.length > 1}
              <button type="button" class="button danger" onclick={removeTrack}>{t.editor.removeTrack(version.type)}</button>
            {/if}
          </div>
          {#if versions.length > 1}
            <button type="button" class="button danger" onclick={removeVersion}>{t.editor.removeVersion(version.type)}</button>
          {/if}
        </section>
      {/if}

      <TagField bind:this={tagField} bind:tags={form.tags} known={knownTags} />
      <label>{t.editor.note} <textarea rows="3" bind:value={form.note} maxlength="5000"></textarea></label>
      {#if id !== undefined}
        <button type="button" class="button danger" disabled={busy} onclick={() => remove(id)}>{t.editor.deleteSong}</button>
      {/if}

      <footer>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        {#if progress}<p class="muted" role="status">{progress}</p>{/if}
        <a class="button" href={parent} onclick={(e) => router.followBack(e, parent)}>{t.cancel}</a>
        <button class="button primary" disabled={busy}>
          {busy ? t.editor.saving : asRequest ? t.requests.submit : t.editor.save}
        </button>
      </footer>
    </form>
  {:else if error}
    <p class="error" role="alert">{error}</p>
    <p><a class="button" href={paths.songs}>{t.editor.backToSongs}</a></p>
  {/if}
</main>

{#if imported}
  <TrackDialog
    data={imported.data} tracks={imported.score.tracks} detectedMelody={imported.score.melody} hasChords={typeof imported.file !== 'number' && chordSheet(imported.score.bars) !== ''}
    writtenLyrics={imported.score.lyrics}
    onchoose={addTracks} oncancel={() => (imported = undefined)}
  />
{/if}
{#if addingLyrics && form}
  <LyricsDialog
    content={form.arrangements[selected]!.content} score={addingLyrics.score}
    onadd={insertLyrics} oncancel={() => (addingLyrics = undefined)}
  />
{/if}

<style>
  main { max-width: 72rem; }
  form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  /* Always visible and within reach of the thumb, above the navigation. */
  footer {
    position: sticky; bottom: var(--nav-height, 0px); z-index: 1;
    display: grid; grid-template-columns: 1fr 2fr; gap: 0.75rem;
    margin: 0 -1rem -1rem; padding: 0.75rem 1rem;
    background: var(--grain) var(--paper); border-top: 1px solid var(--line);
  }
  footer p { grid-column: 1 / -1; }
  @media (min-width: 60rem) {
    footer { grid-template-columns: auto auto; justify-content: end; }
    footer .button { min-width: 10rem; }
  }
  .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.75rem; }
  .instruments { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .instruments span, .instruments p { flex: 0 0 100%; font-size: 0.875rem; }
  .instruments span { color: var(--muted); }
  .instruments [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); font-weight: 600; }
  .instruments [aria-disabled='true'] { cursor: default; }
  section { display: grid; gap: 0.75rem; padding-top: 1rem; border-top: 1px solid var(--line); }
  /* Belongs to the choice above it. */
  .version { padding-top: 0; border-top: 0; }
  .version > p:first-child { margin-top: 0; }
  .heading { display: flex; align-items: center; justify-content: space-between; min-height: 2.75rem; }
  h2 { font-size: 1rem; }
  h3 { font-size: 0.9375rem; }
  .fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }
  .track { padding: 0.875rem; border: 1px solid var(--line); border-radius: var(--radius); }
  @media (min-width: 60rem) { .start { justify-self: start; } }
  section p { margin-top: -0.5rem; font-size: 0.875rem; }
  .import { display: grid; gap: 0.5rem; padding: 0.875rem; border: 1px dashed var(--line); border-radius: var(--radius); }
  .import p { font-size: 0.875rem; text-align: center; }
  .add { padding: 0 0.875rem 0 0.625rem; border-style: dashed; color: var(--muted); }
  @media (min-width: 60rem) {
    .import { grid-template-columns: auto 1fr; align-items: center; gap: 1rem; }
    .import p { text-align: left; }
  }
  .danger { justify-self: start; }
</style>
