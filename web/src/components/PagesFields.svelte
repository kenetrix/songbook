<script lang="ts">
  import { fileUrl } from '../lib/api/files';
  import { t } from '../lib/i18n';
  import Icon from './Icon.svelte';

  interface Props {
    pages: number[];
    /** Opens the choice of further photos or PDFs. */
    onadd: () => void;
    disabled: boolean;
  }

  /** Puts the pages of a version in order. */
  let { pages = $bindable(), onadd, disabled }: Props = $props();

  function move(from: number, to: number) {
    const moved = [...pages];
    moved.splice(to, 0, ...moved.splice(from, 1));
    pages = moved;
  }
</script>

<ol>
  {#each pages as id, i (id)}
    <li>
      <img src={fileUrl(id)} alt={t.pages.page(i + 1, pages.length)} loading="lazy" />
      <div>
        <button type="button" class="button" aria-label={t.pages.earlier(i + 1)} disabled={i === 0} onclick={() => move(i, i - 1)}>‹</button>
        <span>{i + 1}</span>
        <button type="button" class="button" aria-label={t.pages.later(i + 1)} disabled={i === pages.length - 1} onclick={() => move(i, i + 1)}>›</button>
      </div>
      <!-- The last page only goes together with the version. -->
      <button
        type="button" class="button danger" aria-label={t.pages.remove(i + 1)} disabled={pages.length === 1}
        onclick={() => (pages = pages.filter((_, other) => other !== i))}>{t.pages.removeShort}</button
      >
    </li>
  {/each}
</ol>
<button type="button" class="button add" {disabled} onclick={onadd}><Icon name="plus" />{t.pages.add}</button>

<style>
  ol { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 1rem; margin: 0; padding: 0; list-style: none; }
  li { display: grid; gap: 0.5rem; align-content: start; }
  img { width: 100%; aspect-ratio: 1 / 1.414; object-fit: contain; background: #fff; border: 1px solid var(--line); border-radius: var(--radius); }
  li div { display: flex; align-items: center; justify-content: space-between; }
  li div .button { min-width: 2.75rem; padding: 0; }
  @media (min-width: 60rem) { .add { justify-self: start; } }
</style>
