<script lang="ts">
  import { t } from '../lib/i18n';
  import { instrumentNames, paths } from '../lib/state/router.svelte';
  import Icon from './Icon.svelte';

  /** Round buttons above the navigation to choose an instrument. */
  let { onclose }: { onclose: () => void } = $props();

  /** Moves the focus into the menu, so that the keyboard goes on there. */
  const focusFirst = (menu: HTMLElement) => menu.querySelector('a')?.focus({ preventScroll: true });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<button type="button" class="backdrop" tabindex="-1" aria-label={t.close} onclick={onclose}></button>
<div class="picker" id="instrument-menu" role="group" aria-label={t.instrumentMenu.choose} {@attach focusFirst}>
  {#each instrumentNames as name, i (name)}
    <a href={paths.instrument(name)} style:--delay="{i * 40}ms" onclick={onclose}>
      <span class="circle"><Icon name={name} /></span>
      {t.instrumentMenu.names[name]}
    </a>
  {/each}
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 1; border: 0; background: rgb(0 0 0 / 0.7); cursor: default; }
  .picker {
    position: fixed; z-index: 2; left: 50%; bottom: calc(4.5rem + env(safe-area-inset-bottom));
    display: flex; gap: clamp(0.5rem, 3vw, 1.25rem); transform: translateX(-50%);
  }
  a {
    display: grid; justify-items: center; gap: 0.375rem; color: #fff; font-size: 0.875rem; font-weight: 600;
    text-decoration: none; animation: rise 0.18s ease-out var(--delay) backwards;
  }
  /* The ones in the middle sit higher, so that the buttons form an arc. */
  a:nth-child(2), a:nth-child(3) { margin-top: -1.75rem; margin-bottom: 1.75rem; }
  .circle {
    display: grid; place-items: center; width: 4rem; height: 4rem; border: 1px solid var(--line); border-radius: 50%;
    background: var(--raised); color: var(--ink); box-shadow: 0 4px 14px rgb(0 0 0 / 0.3);
  }
  .circle :global(svg) { width: 2rem; height: 2rem; }
  a:focus-visible { outline: none; }
  a:focus-visible .circle, a:hover .circle { border-color: var(--accent); color: var(--accent); }
  a:focus-visible .circle { outline: 3px solid var(--accent); outline-offset: 2px; }
  @keyframes rise { from { opacity: 0; transform: translateY(1.5rem) scale(0.6); } }
  @media (prefers-reduced-motion: reduce) { a { animation: none; } }
  /* Next to the navigation at the side. */
  @media (min-width: 60rem) {
    .picker { left: 12rem; bottom: auto; top: 3.25rem; transform: none; }
    a:nth-child(2), a:nth-child(3) { margin-block: 0; }
  }
</style>
