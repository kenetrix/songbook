<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../lib/i18n';
  import {
    breakBefore, canJoinPrevious, chordsOf, joinNextWord, joinPrevious, moveChords, parseRows, readChords, rewriteWord, setChords, wordsOf, writeRows,
    type Row, type TextRow, type WordRange,
  } from '../lib/music/arrange';

  /** Shows lyrics with chords, in which every word can be tapped to change the lines and chords. */
  let { content = $bindable() }: { content: string } = $props();

  interface Selection {
    row: number;
    word: number;
  }

  let sheet: HTMLElement;
  let selected = $state<Selection>();
  let invalidChord = $state(false);
  /** Texts before and after each change made here. */
  let history = $state.raw<{ before: string; after: string }[]>([]);

  const rows = $derived(parseRows(content));
  /** The text may also have been changed by typing, which must not get lost. */
  const canUndo = $derived(history.at(-1)?.after === content);

  function select(row: number, word: number) {
    selected = selected?.row === row && selected.word === word ? undefined : { row, word };
    invalidChord = false;
  }

  function apply(changed: Row[], next: Selection | undefined = selected) {
    invalidChord = false;
    selected = next;
    const after = writeRows(changed);
    if (after === content) return;
    history = [...history, { before: content, after }];
    content = after;
  }

  /** Keeps the keyboard focus on the word, because the buttons move with it. */
  async function act(changed: Row[], next?: Selection) {
    apply(changed, next);
    await tick();
    sheet.querySelector<HTMLElement>('.word[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  function undo() {
    content = history.at(-1)!.before;
    history = history.slice(0, -1);
    selected = undefined;
  }

  function changeChords({ row, word }: Selection, input: string) {
    const names = readChords(input);
    if (names) apply(setChords(rows, row, word, names));
    else invalidChord = true;
  }

  /** A word cut at its chords. */
  function piecesOf(row: TextRow, range: WordRange): { chord: string; text: string }[] {
    const chords = chordsOf(row, range);
    const pieces = chords.map(({ name, at }, i) => ({ chord: name, text: row.text.slice(at, Math.min(chords[i + 1]?.at ?? Infinity, range.next)) }));
    const before = row.text.slice(range.start, Math.min(chords[0]?.at ?? Infinity, range.next));
    return before || !pieces.length ? [{ chord: '', text: before }, ...pieces] : pieces;
  }

  /** Enter would save the whole song. */
  function confirmOnEnter(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.currentTarget.blur();
  }
</script>

{#snippet panel(row: TextRow, range: WordRange, at: Selection)}
  {const chords = $derived(chordsOf(row, range))}
  {const words = $derived(wordsOf(row).length)}
  <div class="panel" role="group" aria-label={t.arrange.title}>
    <div class="fields">
      {#if row.text}
        <label>
          {t.arrange.word}
          <input
            value={row.text.slice(range.start, range.end).trim()} autocapitalize="off" autocomplete="off"
            onkeydown={confirmOnEnter} onchange={(e) => apply(rewriteWord(rows, at.row, at.word, e.currentTarget.value))}
          />
        </label>
      {/if}
      <label>
        {t.arrange.chord}
        <input
          value={chords.map(({ name }) => name).join(' ')} placeholder={t.arrange.chordPlaceholder}
          autocapitalize="off" autocomplete="off" spellcheck="false" aria-invalid={invalidChord}
          onkeydown={confirmOnEnter} onchange={(e) => changeChords(at, e.currentTarget.value)}
        />
      </label>
    </div>
    {#if invalidChord}<p class="error" role="alert">{t.arrange.invalidChord}</p>{/if}
    <div class="actions">
      {#if at.word > 0}
        <button type="button" class="button wide" onclick={() => act(breakBefore(rows, at.row, at.word), { row: at.row + 1, word: 0 })}>{t.arrange.breakBefore}</button>
      {:else if canJoinPrevious(rows, at.row)}
        <button
          type="button" class="button wide"
          onclick={() => act(joinPrevious(rows, at.row), { row: at.row - 1, word: wordsOf(rows[at.row - 1] as TextRow).length })}
        >{t.arrange.joinPrevious}</button>
      {/if}
      {#if at.word < words - 1}
        <button type="button" class="button wide" onclick={() => act(joinNextWord(rows, at.row, at.word))}>{t.arrange.joinNext}</button>
      {/if}
      {#if chords.length && words > 1}
        <button
          type="button" class="button" disabled={at.word === 0}
          onclick={() => act(moveChords(rows, at.row, at.word, -1), { row: at.row, word: at.word - 1 })}
        >{t.arrange.chordBack}</button>
        <button
          type="button" class="button" disabled={at.word === words - 1}
          onclick={() => act(moveChords(rows, at.row, at.word, 1), { row: at.row, word: at.word + 1 })}
        >{t.arrange.chordForward}</button>
      {/if}
    </div>
  </div>
{/snippet}

<div class="top">
  <p class="muted">{t.arrange.hint}</p>
  <button type="button" class="button" disabled={!canUndo} onclick={undo}>{t.arrange.undo}</button>
</div>
<div class="sheet" bind:this={sheet}>
  {#each rows as row, r (r)}
    {#if row.type === 'text'}
      {const words = $derived(wordsOf(row))}
      <p class={{ chords: row.chords.length > 0 }}>
        {#each words as range, w (w)}
          <button type="button" class="word" aria-pressed={selected?.row === r && selected.word === w} onclick={() => select(r, w)}
            >{#each piecesOf(row, range) as piece, p (p)}<span class="piece"
                >{#if row.chords.length}<b>{piece.chord}</b>{/if}{#if row.text}<span>{piece.text}</span>{/if}</span
              >{/each}</button
          >{/each}
      </p>
      {#if selected?.row === r && words[selected.word]}{@render panel(row, words[selected.word]!, selected)}{/if}
    {:else if row.line !== 'skip'}
      {#if row.line.type === 'section'}
        <h2>{row.line.label}</h2>
      {:else if row.line.type === 'comment'}
        <p class="comment">{row.line.text}</p>
      {:else if row.line.type === 'tab'}
        <pre>{row.line.text}</pre>
      {:else}
        <div class="gap"></div>
      {/if}
    {/if}
  {/each}
</div>

<style>
  .top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; }
  .top p { font-size: 0.875rem; }
  /* Looks like the song itself, only with more room to tap. */
  .sheet { font-size: 1.1875rem; line-height: 1.4; }
  .word { padding: 0.25rem 0; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; vertical-align: bottom; cursor: pointer; }
  .word:hover { background: color-mix(in oklab, var(--marker) 30%, transparent); }
  .word[aria-pressed='true'] { background: var(--marker); color: var(--on-marker); }
  .piece { display: inline-flex; flex-direction: column; vertical-align: bottom; white-space: pre; }
  .piece > span { min-height: 1.4em; font-weight: 600; }
  b { min-height: 1.4em; padding-right: 0.35em; color: color-mix(in oklab, var(--mark) 75%, var(--muted)); font-size: 0.8125rem; font-weight: 500; line-height: 1.4; }
  b:empty { padding: 0; }
  .word[aria-pressed='true'] b { color: inherit; }
  h2 { margin: 0.75rem 0 0.25rem; font-size: 0.9375rem; color: var(--muted); }
  .comment { font-size: 1rem; font-style: italic; color: var(--muted); }
  .gap { height: 1rem; }
  pre { margin: 0.5rem 0; overflow-x: auto; font: 0.8125rem/1.45 var(--mono); }
  .panel { display: grid; gap: 0.75rem; margin: 0.5rem 0 1rem; padding: 0.75rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--raised); font-size: 1rem; }
  .fields, .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .fields label:only-child, .wide { grid-column: 1 / -1; }
  .fields input { width: 100%; min-width: 0; }
</style>
