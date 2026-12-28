<script lang="ts">
  import { messageOf } from '../lib/api/client';
  import { setFavorite } from '../lib/api/songs';
  import { t } from '../lib/i18n';
  import Icon from './Icon.svelte';

  interface Props {
    id: number;
    title: string;
    favorite: boolean;
    onchange: (favorite: boolean) => void;
    onerror: (message: string) => void;
  }
  let { id, title, favorite, onchange, onerror }: Props = $props();
  let busy = $state(false);

  /** Shows the change right away and reverts it if saving fails. */
  async function toggle() {
    if (busy) return;
    busy = true;
    const next = !favorite;
    onchange(next);
    try {
      await setFavorite(id, next);
    } catch (e) {
      onchange(!next);
      onerror(messageOf(e));
    } finally {
      busy = false;
    }
  }
</script>

<button class={['button', 'bare', { on: favorite }]} aria-pressed={favorite} aria-label={t.song.favorite(title)} onclick={toggle}>
  <Icon name="heart" filled={favorite} />
</button>

<style>
  button { color: var(--muted); }
  .on { color: var(--accent); }
</style>
