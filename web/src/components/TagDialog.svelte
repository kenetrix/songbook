<script lang="ts">
  import { t } from '../lib/i18n';
  import { modal } from '../lib/modal';
  import { matchingTags } from '../lib/tags';

  interface Props {
    tags: string[];
    onchoose: (tag: string) => void;
    onclose: () => void;
  }

  /** Lets the user pick one of all tags. */
  let { tags, onchoose, onclose }: Props = $props();

  /** Fewer tags are found faster by looking. */
  const SEARCH_FROM = 10;
  let query = $state('');
  const shown = $derived(matchingTags(tags, query));
</script>

<!-- Escape is handled by the browser through oncancel; the click handler only covers the backdrop. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class="modal"
  {@attach modal}
  aria-labelledby="tags-title"
  oncancel={(e) => {
    e.preventDefault();
    onclose();
  }}
  onclick={(e) => e.target === e.currentTarget && onclose()}
>
  <div class="body">
    <!-- Takes the focus, so that phones do not open the keyboard. Svelte does not pass on a plain autofocus attribute. -->
    <h2 id="tags-title" tabindex="-1" {@attach (node) => node.setAttribute('autofocus', '')}>{t.list.chooseTag}</h2>
    {#if tags.length >= SEARCH_FROM}
      <input type="search" aria-label={t.list.searchTags} placeholder={t.list.searchTags} bind:value={query} />
    {/if}
    <div class="tags">
      {#each shown as tag (tag)}
        <button type="button" class="button" onclick={() => onchoose(tag)}>{tag}</button>
      {:else}
        <p class="muted">{t.list.noTags}</p>
      {/each}
    </div>
    <button type="button" class="button" onclick={onclose}>{t.close}</button>
  </div>
</dialog>

<style>
  h2:focus-visible { outline: none; }
  .body { display: grid; gap: 0.75rem; padding: 1.25rem; }
  h2 { font-size: 1.125rem; }
  .tags { display: flex; flex-wrap: wrap; align-content: start; gap: 0.5rem; max-height: 50dvh; overflow-y: auto; }
  .tags .button { max-width: 100%; border-radius: 1.375rem; overflow-wrap: anywhere; white-space: normal; }
</style>
