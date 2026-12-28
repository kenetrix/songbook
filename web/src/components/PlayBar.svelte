<script lang="ts">
  import type { Arrangement } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { AutoScroll } from '../lib/state/autoscroll.svelte';
  import { fontSize } from '../lib/state/fontsize.svelte';
  import { MAX_CAPO, MAX_SPEED, MAX_TRANSPOSE, type SongPlaySettings } from '../lib/state/playsettings.svelte';
  import Icon from './Icon.svelte';
  import Stepper from './Stepper.svelte';

  /** Controls for playing, always at the bottom of the screen. */
  let { arrangement, settings }: { arrangement: Arrangement; settings: SongPlaySettings } = $props();

  let panel = $state<'key' | 'size'>();
  const current = $derived(settings.of(arrangement));
  // Only chords can be moved, not the positions in a tab.
  const canTranspose = $derived(arrangement.kind === 'chords');
  const isChanged = $derived(current.transpose !== 0 || current.shift !== 0);

  const scroll = new AutoScroll(() => current.speed * fontSize.current);
  // Another arrangement has another length, so it does not just go on there.
  $effect(() => {
    void arrangement.id;
    return () => scroll.stop();
  });

  const toggle = (name: 'key' | 'size') => (panel = panel === name ? undefined : name);
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (panel = undefined)} />

<div class="bar" role="toolbar" aria-label={t.play.label}>
  {#if panel === 'key' && canTranspose}
    <div class="panel" id="play-panel">
      <div class="row">
        <span>{t.play.transpose}</span>
        <Stepper
          value={t.play.semitones(current.transpose)} less={t.play.lower} more={t.play.higher}
          canLess={current.transpose > -MAX_TRANSPOSE} canMore={current.transpose < MAX_TRANSPOSE}
          onstep={(step) => settings.change(arrangement, { transpose: current.transpose + step })}
        />
      </div>
      {#if arrangement.instrument === 'guitar'}
        <div class="row">
          <span>{t.play.capo}</span>
          <Stepper
            value={t.play.capoFret(current.capo)} less={t.play.capoDown} more={t.play.capoUp}
            canLess={current.capo > 0} canMore={current.capo < MAX_CAPO}
            onstep={(step) => settings.change(arrangement, { capo: current.capo + step })}
          />
        </div>
        <p class="muted">{t.play.capoHint}</p>
      {/if}
      <button
        type="button" class="button" disabled={!isChanged}
        onclick={() => settings.change(arrangement, { transpose: 0, capo: null })}>{t.play.reset}</button
      >
    </div>
  {:else if panel === 'size'}
    <div class="panel" id="play-panel">
      <div class="row">
        <span>{t.play.size}</span>
        <Stepper
          value={t.play.percent(fontSize.current)} less={t.play.smaller} more={t.play.larger}
          canLess={fontSize.canShrink} canMore={fontSize.canGrow} onstep={(step) => fontSize.change(step)}
        />
      </div>
      <p class="muted">{t.play.sizeHint}</p>
    </div>
  {/if}

  <div class="controls">
    <button
      type="button" class="button primary" aria-label={scroll.running ? t.play.pause : t.play.start}
      onclick={() => scroll.toggle()}><Icon name={scroll.running ? 'pause' : 'play'} /></button
    >
    <Stepper
      value={String(current.speed)} less={t.play.slower} more={t.play.faster}
      canLess={current.speed > 1} canMore={current.speed < MAX_SPEED}
      onstep={(step) => settings.change(arrangement, { scrollSpeed: current.speed + step })}
    />
    <span class="space"></span>
    {#if canTranspose}
      <button
        type="button" class={['button', { changed: isChanged }]} aria-label={t.play.keyPanel} aria-expanded={panel === 'key'}
        aria-controls="play-panel" onclick={() => toggle('key')}>♯♭</button
      >
    {/if}
    <button
      type="button" class="button" aria-label={t.play.size} aria-expanded={panel === 'size'}
      aria-controls="play-panel" onclick={() => toggle('size')}>Aa</button
    >
  </div>
</div>

<style>
  .bar {
    position: fixed; z-index: 1; inset: auto 0 0; padding-bottom: env(safe-area-inset-bottom);
    background: var(--raised); border-top: 1px solid var(--line);
  }
  .controls, .panel { max-width: var(--page); margin: 0 auto; padding: 0.5rem 1rem; }
  .controls { display: flex; align-items: center; gap: 0.5rem; }
  .controls > .button { min-width: 2.75rem; padding: 0 0.75rem; }
  .space { flex: 1; }
  .panel { display: grid; gap: 0.75rem; padding-block: 1rem 0.5rem; }
  .row { display: flex; align-items: center; justify-content: space-between; }
  .row :global(output) { min-width: 4.5rem; }
  .panel p { font-size: 0.875rem; }
  [aria-expanded='true'], .changed { border-color: var(--mark); }
  .changed { color: var(--mark); }
</style>
