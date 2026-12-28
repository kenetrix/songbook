<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ArrangementFields from '../components/ArrangementFields.svelte';
  import Icon from '../components/Icon.svelte';
  import LyricsDialog from '../components/LyricsDialog.svelte';
  import TagField from '../components/TagField.svelte';
  import TrackDialog from '../components/TrackDialog.svelte';
  import VersionPicker from '../components/VersionPicker.svelte';
  import { ApiError, messageOf } from '../lib/api/client';
  import { downloadFile, uploadFile } from '../lib/api/files';
  import { requestSong } from '../lib/api/requests';
  import { createSong, deleteSong, getSong, listTags, updateSong } from '../lib/api/songs';
  import type { Arrangement, SongInput } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { parseScore, readImport } from '../lib/importing';
  import { arrangementLabels } from '../lib/labels';
  import { addLyrics, hasOnlyChords } from '../lib/music/addlyrics';
  import { chordSheet } from '../lib/music/detect';
  import { lyricsSheet } from '../lib/music/lyrics';
  import type { ChordOptions, ScoreInfo, TrackInfo } from '../lib/music/score';
  import type { TextSong } from '../lib/music/textfile';
  import { formatTuning, mainTuning } from '../lib/music/tuning';
  import { instrumentsOf } from '../lib/tags';
  import { isPageFile, MAX_PAGES } from '../lib/pages';
  import { dialog } from '../lib/state/dialog.svelte';
  import { requests } from '../lib/state/requests.svelte';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  /** Without an id a new song is created. Members submit it as a request. */
  let { id }: { id?: number } = $props();

  const newArrangement = (): Arrangement => ({
    id: 0, name: '', instrument: 'guitar', kind: 'chords', content: '', key: '', tempo: 0, capo: 0, tuning: '',
    fileId: 0, track: 0, pages: [],
  });

  const parent = $derived(id === undefined ? paths.songs : paths.song(id));
  const asRequest = $derived(id === undefined && !session.isAdmin);
  const heading = $derived(
    asRequest ? t.requests.create : id === undefined ? t.editor.newSong : t.editor.editSong,
  );

  let form = $state<SongInput>();
  let selected = $state(0);
  const labels = $derived(arrangementLabels(form?.arrangements ?? []));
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
  let pageInput = $state<HTMLInputElement>();
  /** Whether chosen pages belong to the selected arrangement instead of a new one. */
  let extendPages = false;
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
    form = draft ? (JSON.parse(draft) as SongInput) : input;
  }

  async function load() {
    if (id === undefined) {
      open({ title: '', artist: '', note: '', tags: [], arrangements: [newArrangement()] });
      return;
    }
    try {
      const { title, artist, note, tags, arrangements } = await getSong(id);
      open({ title, artist, note, tags, arrangements });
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
    const input = $state.snapshot(form)!;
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

  function addArrangement() {
    form!.arrangements.push(newArrangement());
    selected = form!.arrangements.length - 1;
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
    current.content = addLyrics(current.content, lyrics, score && { bars: score.bars, melody });
  }

  async function readFiles(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    if (!files.length) return;
    input.value = ''; // The same file can be chosen again.
    if (input !== pageInput) extendPages = false;
    busy = true;
    error = '';
    try {
      if (extendPages && !files.every(isPageFile)) throw new ApiError({ code: 'unreadable_page' });
      const result = await readImport(files, (page) => (progress = t.pages.preparing(page)));
      if (result.type === 'pages') await addPages(result.pages, files[0]!);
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

  function choosePages(extend: boolean) {
    extendPages = extend;
    pageInput!.click();
  }

  /**
   * Adds arrangements and fills in what is still empty. Those in front come
   * before the existing ones. The first of the new ones is shown.
   */
  function insertArrangements(added: Arrangement[], { title, artist }: { title: string; artist: string }, front: Arrangement[] = []) {
    form!.title ||= title;
    form!.artist ||= artist;
    // The empty arrangement of a new song has served its purpose.
    const kept = form!.arrangements.filter((a) => a.id !== 0 || a.name || a.content.trim() || a.fileId || a.pages.length);
    selected = front.length ? 0 : kept.length;
    form!.arrangements = [...front, ...kept, ...added];
  }

  function addText({ title, artist, ...sheet }: TextSong) {
    insertArrangements([{ ...newArrangement(), ...sheet }], { title, artist });
  }

  async function addPages(images: Blob[], source: File) {
    const current = extendPages ? form!.arrangements[selected] : undefined;
    if ((current?.pages.length ?? 0) + images.length > MAX_PAGES) {
      throw new ApiError({ code: 'too_many_pages', limit: MAX_PAGES });
    }
    const pages: number[] = [];
    for (const [i, image] of images.entries()) {
      progress = t.pages.uploading(i + 1, images.length);
      pages.push(await uploadFile(new File([image], source.name, { type: image.type })));
    }
    if (current) current.pages = [...current.pages, ...pages];
    else insertArrangements([{ ...newArrangement(), kind: 'pages', instrument: 'piano', pages }], { title: '', artist: '' });
  }

  function chordText({ bars }: ScoreInfo, { lyrics, melody }: ChordOptions): string {
    return lyrics.trim() ? lyricsSheet(bars, lyrics, melody) : chordSheet(bars, melody);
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
      const chords = options
        ? [{ ...newArrangement(), name: t.kinds.chords, content: chordText(score, options), tempo: score.tempo, tuning: mainTuning(score.tracks, options.melody) }]
        : [];
      insertArrangements(added, score, chords);
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  async function removeArrangement() {
    if (!(await dialog.confirm(t.editor.confirmRemoveArrangement(labels[selected]!)))) return;
    form!.arrangements.splice(selected, 1);
    selected = Math.max(0, selected - 1);
  }
</script>

<svelte:window onpagehide={keepDraft} />

{#snippet importButtons()}
  <button type="button" class="button" disabled={busy} onclick={() => fileInput!.click()}>
    <Icon name="upload" />{t.score.import}
  </button>
  <button type="button" class="button" disabled={busy} onclick={() => choosePages(false)}>
    <Icon name="pages" />{t.pages.import}
  </button>
{/snippet}

<main class="page">
  {#if form}
    <form novalidate onsubmit={save}>
      <h1>{heading}</h1>
      {#if asRequest}<p class="muted">{t.requests.explanation}</p>{/if}

      <!-- Without "accept", because phones do not know these file types and would gray them out. -->
      <input type="file" hidden bind:this={fileInput} onchange={(e) => readFiles(e.currentTarget)} />
      <!-- Here "accept" makes phones offer the camera and the photos. -->
      <input
        type="file" hidden multiple accept="image/*,application/pdf" bind:this={pageInput}
        onchange={(e) => readFiles(e.currentTarget)}
      />
      {#if id === undefined}
        <!-- First, because the import fills in the fields below. -->
        <div class="import">
          {@render importButtons()}
          <p class="muted">{t.score.importHint}</p>
        </div>
      {/if}

      <div class="pair">
        <label>{t.editor.title} <input bind:value={form.title} required maxlength="200" /></label>
        <label>{t.editor.artist} <input bind:value={form.artist} maxlength="200" /></label>
      </div>

      <section aria-labelledby="arrangements-title">
        <h2 id="arrangements-title">{t.editor.arrangements}</h2>
        <p class="muted">{t.editor.arrangementsHint}</p>
        <VersionPicker arrangements={form.arrangements} bind:selected />
        <div class="add">
          <button type="button" class="button" onclick={addArrangement}><Icon name="plus" />{t.editor.addArrangement}</button>
          {#if id !== undefined}{@render importButtons()}{/if}
        </div>
      </section>

      {#key form.arrangements[selected]}
        <ArrangementFields
          bind:arrangement={form.arrangements[selected]!} named={form.arrangements.length > 1}
          onaddlyrics={canAddLyrics ? startLyrics : undefined} onaddpages={() => choosePages(true)} onaddtracks={chooseMoreTracks} {busy}
        />
      {/key}
      {#if form.arrangements.length > 1}
        <button type="button" class="button danger" onclick={removeArrangement}>{t.editor.removeArrangement(labels[selected]!)}</button>
      {/if}

      <TagField bind:this={tagField} bind:tags={form.tags} known={knownTags} instruments={instrumentsOf(form.arrangements)} />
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
    background: var(--paper); border-top: 1px solid var(--line);
  }
  footer p { grid-column: 1 / -1; }
  @media (min-width: 60rem) {
    footer { grid-template-columns: auto auto; justify-content: end; }
    footer .button { min-width: 10rem; }
  }
  .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.75rem; }
  section { display: grid; gap: 0.75rem; padding-top: 1rem; border-top: 1px solid var(--line); }
  h2 { font-size: 1rem; }
  section p { margin-top: -0.5rem; font-size: 0.875rem; }
  .import { display: grid; gap: 0.5rem; padding: 0.875rem; border: 1px dashed var(--line); border-radius: var(--radius); }
  .import p { font-size: 0.875rem; text-align: center; }
  .add { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.5rem; }
  @media (min-width: 60rem) {
    .import { grid-template-columns: auto auto 1fr; align-items: center; gap: 1rem; }
    .import p { text-align: left; }
    .add { grid-template-columns: repeat(3, max-content); }
  }
  .danger { justify-self: start; }
</style>
