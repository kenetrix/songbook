<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n';
  import { router } from '../lib/state/router.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** The page above this one. */
    back: string;
    backLabel: string;
    heading?: string;
    /** Replaces the label while the heading in the page is out of sight. */
    title?: string;
    /** Buttons on the right. */
    children?: Snippet;
  }
  let { back, backLabel, heading, title, children }: Props = $props();

  let scrollY = $state(0);
</script>

<svelte:window bind:scrollY />

<!-- Stays at the top, so the way back is always within reach. -->
<header class={{ scrolled: scrollY > 8 }}>
  <a class="button bare" href={back} aria-label={t.backTo(backLabel)} onclick={(e) => router.followBack(e, back)}>
    <Icon name="back" />{#if !heading && !title}{backLabel}{/if}
  </a>
  {#if heading}
    <h1>{heading}</h1>
  {:else}
    <span class="title" aria-hidden="true">{title}</span>
  {/if}
  {@render children?.()}
</header>

<style>
  header {
    --top: env(safe-area-inset-top);
    position: sticky; top: 0; z-index: 2;
    display: flex; align-items: center; gap: 0.25rem;
    min-height: calc(3.5rem + var(--top));
    margin: calc(-1 * max(1rem, var(--top))) -1rem 0.5rem;
    padding: var(--top) 0.5rem 0;
    background: var(--grain) var(--paper);
    border-bottom: 1px solid transparent;
  }
  .scrolled { border-color: var(--line); }
  /* On phones it looks like the bar at the bottom, clearly apart from the page. */
  @media (max-width: 59.99rem) {
    header { background: var(--raised); border-color: var(--line); }
    /* Keeps the page from showing above the bar while the screen bounces. */
    header::before { content: ''; position: absolute; inset: auto 0 100%; height: 50vh; background: inherit; }
  }
  a { flex: none; padding: 0 0.625rem; }
  h1, .title { flex: 1; min-width: 0; }
  .title { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
</style>
