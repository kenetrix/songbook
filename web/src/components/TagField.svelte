<script lang="ts">
  import { t } from '../lib/i18n';
  import Icon from './Icon.svelte';

  /** known are the tags of the library, offered as suggestions. */
  let { tags = $bindable(), known }: { tags: string[]; known: string[] } = $props();

  let text = $state('');
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const suggestions = $derived(known.filter((tag) => !tags.some((other) => same(other, tag))));

  function add(raw: string) {
    for (const part of raw.split(',')) {
      const name = part.trim().replace(/\s+/g, ' ');
      if (!name || tags.some((tag) => same(tag, name))) continue;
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
  {#if tags.length}
    <div class="row" role="group" aria-label={t.editor.tags}>
      {#each tags as tag (tag)}
        <button type="button" class="button chosen" aria-label={t.editor.removeTag(tag)} onclick={() => (tags = tags.filter((other) => other !== tag))}>
          {tag}<Icon name="cross" />
        </button>
      {/each}
    </div>
  {/if}
  {#if suggestions.length}
    <div class="row" role="group" aria-label={t.editor.knownTags}>
      {#each suggestions as tag (tag)}
        <button type="button" class="button muted" aria-label={t.editor.addTag(tag)} onclick={() => add(tag)}><Icon name="plus" />{tag}</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .field { display: grid; gap: 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .button { gap: 0.25rem; padding: 0 0.75rem; font-size: 0.875rem; overflow-wrap: anywhere; white-space: normal; }
  .button :global(svg) { width: 1rem; height: 1rem; }
  .chosen { border-color: var(--mark); font-weight: 600; }
</style>
