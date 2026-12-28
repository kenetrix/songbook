<script lang="ts">
  import { fileUrl } from '../lib/api/files';
  import { t } from '../lib/i18n';

  /** Sheet music as images, one page below the other. */
  let { pages, scale }: { pages: number[]; scale: number } = $props();
</script>

<div class="pages">
  {#each pages as id, i (i)}
    <img src={fileUrl(id)} alt={t.pages.page(i + 1, pages.length)} loading="lazy" style:width="{scale * 100}%" />
  {/each}
</div>

<style>
  /* Enlarged pages are moved sideways within the frame. */
  .pages { display: grid; gap: 0.75rem; overflow-x: auto; }
  /* Until it is loaded, a page takes the room of a sheet of paper. */
  img { display: block; max-width: none; height: auto; aspect-ratio: auto 1 / 1.414; margin: 0 auto; background: #fff; border-radius: 2px; }
</style>
