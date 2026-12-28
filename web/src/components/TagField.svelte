<script lang="ts">
  import { t } from '../lib/i18n';
  import type { Instrument } from '../lib/api/types';
  import { isInstrumentTag, matchingTags } from '../lib/tags';
  import Icon from './Icon.svelte';

  interface Props {
    tags: string[];
    /** Tags of the library, offered as suggestions. */
    known: string[];
    /** Shown as tags that cannot be removed. */
    instruments: Instrument[];
  }

  let { tags = $bindable(), known, instruments }: Props = $props();

  const MOST_SUGGESTIONS = 8;

  let text = $state('');
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const suggestions = $derived(
    matchingTags(known, text).filter((tag) => !tags.some((other) => same(other, tag))).slice(0, MOST_SUGGESTIONS),
  );

  function add(raw: string) {
    for (const part of raw.split(',')) {
      const name = part.trim().replace(/\s+/g, ' ');
      if (!name || isInstrumentTag(name) || tags.some((tag) => same(tag, name))) continue;
      // The spelling already in use keeps the library consistent.
      tags.push(known.find((tag) => same(tag, name)) ?? name);
    }
    text = '';
  }

  /** Takes over what was typed but not confirmed. Phones do not always leave the field first. */
  export function commit() {
    add(text);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.isComposing || !text.trim() || (event.key !== 'Enter' && event.key !== ',')) return;
    event.preventDefault();
    add(text);
  }
</script>

<div class="field">
  <label>
    {t.editor.tags}
    <input bind:value={text} maxlength="40" enterkeyhint="done" placeholder={t.editor.tagsPlaceholder} {onkeydown} onblur={commit} />
  </label>
  <div class="row" role="group" aria-label={t.editor.tags}>
    {#each instruments as instrument (instrument)}<span class="fixed">{t.instruments[instrument]}</span>{/each}
    {#each tags as tag (tag)}
      <button type="button" class="button chosen" aria-label={t.editor.removeTag(tag)} onclick={() => (tags = tags.filter((other) => other !== tag))}>
        {tag}<Icon name="cross" />
      </button>
    {/each}
  </div>
  <p class="muted">{t.editor.instrumentTagsHint}</p>
  <!-- Keeps the focus in the field, or leaving it would add the unfinished text as well. -->
  {#if suggestions.length}
    <div class="row" role="group" aria-label={t.editor.knownTags}>
      {#each suggestions as tag (tag)}
        <button type="button" class="button muted" aria-label={t.editor.addTag(tag)} onmousedown={(e) => e.preventDefault()} onclick={() => add(tag)}><Icon name="plus" />{tag}</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .field { display: grid; gap: 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .button { gap: 0.25rem; padding: 0 0.75rem; font-size: 0.875rem; overflow-wrap: anywhere; white-space: normal; }
  .button :global(svg) { width: 1rem; height: 1rem; }
  .fixed { display: inline-flex; align-items: center; padding: 0 0.75rem; border-radius: 1.375rem; background: var(--line); font-size: 0.875rem; font-weight: 600; }
  p { font-size: 0.875rem; }
  .button { border-radius: 1.375rem; }
  .chosen { border-color: var(--mark); font-weight: 600; }
</style>
