<script module lang="ts">
  import type { IconName } from './Icon.svelte';

  export interface MenuItem {
    path: string;
    label: string;
    icon: IconName;
    hint?: string;
    badge?: number;
  }
</script>

<script lang="ts">
  import Icon from './Icon.svelte';

  let { items }: { items: MenuItem[] } = $props();
</script>

<ul class="card">
  {#each items as item (item.path)}
    <li>
      <a href={item.path}>
        <Icon name={item.icon} />
        <span class="text">{item.label}{#if item.hint}<span class="muted">{item.hint}</span>{/if}</span>
        {#if item.badge}<span class="badge">{item.badge}</span>{/if}
        <span class="chevron"><Icon name="next" /></span>
      </a>
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; overflow: hidden; }
  li + li { border-top: 1px solid var(--line); }
  a { display: flex; align-items: center; gap: 0.875rem; min-height: 3.5rem; padding: 0.375rem 0.75rem 0.375rem 1rem; text-decoration: none; }
  a:focus-visible { outline-offset: -3px; }
  .text { flex: 1; min-width: 0; display: grid; line-height: 1.3; }
  .text .muted { font-size: 0.875rem; }
  .chevron { display: flex; color: var(--muted); }
  @media (hover: hover) { a:hover { background: var(--paper); } }
</style>
