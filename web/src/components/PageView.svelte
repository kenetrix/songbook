<script lang="ts">
  import { fileUrl } from '../lib/api/files';
  import { t } from '../lib/i18n';
  import { measurePage, type PageLook } from '../lib/pagelook';

  /** Sheet music as images, one page below the other. */
  let { pages, scale }: { pages: number[]; scale: number } = $props();

  /** Shows the pages as they were imported, for example because of colored notes. */
  let original = $state(false);

  /** What the loaded pages look like, by the ID of their files. */
  const looks = $state<Record<number, PageLook>>({});

  /** Lightens the gray paper of photos, turns crooked pages straight and leaves out empty margins. */
  function adaptation(look: PageLook | undefined): string | undefined {
    if (!look || original) return undefined;
    const { paper, skew, box, ratio } = look;
    return [
      `--lighten: ${1 / paper}`, `--turn: ${-skew}deg`, `--ratio: ${ratio}`,
      `--width: ${100 / box.width}%`, `--left: ${(-100 * box.left) / box.width}%`, `--top: ${(-100 * box.top) / box.height}%`,
    ].join(';');
  }
</script>

<button type="button" class="button" aria-pressed={original} onclick={() => (original = !original)}>{t.pages.original}</button>
<div class={['pages', { adapted: !original }]}>
  {#each pages as id, i (i)}
    <div class={['sheet', { cropped: !original && looks[id] }]} style="width: {scale * 100}%; {adaptation(looks[id])}">
      <img
        src={fileUrl(id)} alt={t.pages.page(i + 1, pages.length)} loading="lazy"
        onload={(e) => (looks[id] = measurePage(e.currentTarget as HTMLImageElement))}
      />
    </div>
  {/each}
</div>

<style>
  button { display: flex; margin: 0 0 0.75rem auto; min-height: 2.25rem; font-size: 0.875rem; }
  [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); }
  /* Enlarged pages are moved sideways within the frame. */
  .pages { display: grid; gap: 0.75rem; overflow-x: auto; }
  /* Shows only the part of the page with music. */
  .sheet { margin: 0 auto; overflow: hidden; }
  .cropped { position: relative; aspect-ratio: var(--ratio); }
  .cropped img { position: absolute; left: var(--left); top: var(--top); width: var(--width); }
  /* Until it is loaded, a page takes the room of a sheet of paper. */
  img { display: block; width: 100%; height: auto; aspect-ratio: auto 1 / 1.414; background: #fff; border-radius: 2px; }
  /* Only the ink stays visible, as pencil on our paper or as chalk on the board. Blending needs the paper right behind it. */
  .adapted { background: var(--grain) var(--paper); }
  .adapted img {
    filter: grayscale(1) brightness(var(--lighten, 1)) invert(var(--negative));
    rotate: var(--turn, 0deg);
    opacity: 0.85;
    mix-blend-mode: var(--ink-blend);
  }
</style>
