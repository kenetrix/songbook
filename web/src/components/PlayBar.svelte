<script lang="ts">
  import type { Arrangement } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { AutoScroll } from '../lib/state/autoscroll.svelte';
  import { fontSize } from '../lib/state/fontsize.svelte';
  import { MAX_CAPO, MAX_SPEED, MAX_TRANSPOSE, type SongPlaySettings } from '../lib/state/playsettings.svelte';
  import Icon from './Icon.svelte';
  import Stepper from './Stepper.svelte';

  /** Controls for playing, always at the bottom of the screen. */
  let { arrangement, lyricsOnly, settings }: { arrangement: Arrangement; lyricsOnly: boolean; settings: SongPlaySettings } = $props();

  let panel = $state<'key' | 'size'>();
  const current = $derived(settings.of(arrangement));
  // Only chords can be moved, not the positions in a tab.
  const canTranspose = $derived(arrangement.kind === 'chords' && !lyricsOnly);
  const isChanged = $derived(current.transpose !== 0 || current.shift !== 0);

  const scroll = new AutoScroll(() => current.speed * fontSize.current);
  // Another version has another length, so it does not just go on there.
  $effect(() => {
    void [arrangement.id, lyricsOnly];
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
    {#if canTranspose}
      <button
        type="button" class={['tool', { changed: isChanged }]} aria-label={t.play.keyPanel} aria-expanded={panel === 'key'}
        aria-controls="play-panel" onclick={() => toggle('key')}
      >
        <span class="sign">{current.transpose ? t.play.semitones(current.transpose) : '♯♭'}</span>{t.play.keyShort}
      </button>
    {/if}
    <div class="scroll">
      <button
        type="button" class="step" aria-label={t.play.slower} disabled={current.speed <= 1}
        onclick={() => settings.change(arrangement, { scrollSpeed: current.speed - 1 })}><Icon name="minus" /></button
      >
      <div class="start">
        <button
          type="button" class="play" aria-label={scroll.running ? t.play.pause : t.play.start}
          onclick={() => scroll.toggle()}><Icon name={scroll.running ? 'pause' : 'play'} filled={!scroll.running} /></button
        >
        <output>{t.play.speed(current.speed)}</output>
      </div>
      <button
        type="button" class="step" aria-label={t.play.faster} disabled={current.speed >= MAX_SPEED}
        onclick={() => settings.change(arrangement, { scrollSpeed: current.speed + 1 })}><Icon name="plus" /></button
      >
    </div>
    <button
      type="button" class="tool size" aria-label={t.play.size} aria-expanded={panel === 'size'}
      aria-controls="play-panel" onclick={() => toggle('size')}
    >
      <span class="sign">Aa</span>{t.play.sizeShort}
    </button>
  </div>
</div>

<style>
  .bar {
    position: fixed; z-index: 2; inset: auto 0 0; width: min(100%, 32rem); margin-inline: auto;
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--raised); border-top: 1px solid var(--line); border-radius: 1.25rem 1.25rem 0 0;
    box-shadow: 0 -0.5rem 1.5rem light-dark(rgb(70 60 40 / 0.14), rgb(0 0 0 / 0.14));
  }
  @media (min-width: 32rem) { .bar { border-inline: 1px solid var(--line); } }
  /* The play button stays in the middle, whatever is beside it. */
  .controls { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0.5rem 0.75rem; }
  .tool {
    grid-column: 1; justify-self: start; display: grid; justify-items: center; align-content: center; gap: 0.125rem;
    min-width: 4rem; min-height: 3.5rem; padding: 0 0.5rem; border: 0; border-radius: var(--radius);
    background: none; color: var(--muted); font-size: 0.75rem; line-height: 1.2; cursor: pointer;
  }
  .size { grid-column: 3; justify-self: end; }
  .sign { font-size: 1.25rem; font-weight: 600; color: var(--ink); }
  .tool[aria-expanded='true'] { background: var(--paper); }
  .changed, .changed .sign { color: var(--mark); }
  .scroll { grid-column: 2; display: flex; align-items: flex-start; gap: 0.5rem; }
  .step, .play { display: grid; place-items: center; width: 3rem; height: 3rem; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; }
  .step:disabled { opacity: 0.4; cursor: default; }
  .play { background: var(--accent); color: var(--on-accent); }
  .start { display: grid; justify-items: center; gap: 0.25rem; }
  output { min-width: 4rem; font-size: 0.75rem; line-height: 1.2; text-align: center; color: var(--muted); font-variant-numeric: tabular-nums; }
  .panel { display: grid; gap: 0.75rem; padding: 1rem 1.25rem; border-bottom: 1px solid var(--line); }
  .row { display: flex; align-items: center; justify-content: space-between; }
  .row :global(output) { min-width: 4.5rem; }
  .panel p { font-size: 0.875rem; }
</style>
