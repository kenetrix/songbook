<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../lib/i18n';
  import { centsFrom, nearestPitch, pitchName, tunerProfiles, tunings, type TunableInstrument, type Tuning } from '../lib/music/pitch';
  import { keyboard } from '../lib/music/piano';
  import { Tuner } from '../lib/state/tuner.svelte';
  import PianoDiagram from './PianoDiagram.svelte';
  import StringPicker from './StringPicker.svelte';
  import TunerGauge from './TunerGauge.svelte';

  /** Another instrument needs a new panel. */
  let { instrument }: { instrument: TunableInstrument } = $props();

  /** Deviation in cents that nobody hears. */
  const IN_TUNE = 5;
  /** Deviation at which only a little is missing. */
  const CLOSE = 20;
  /** How long a string has to stay in tune to be done, in milliseconds. */
  const SETTLED = 600;

  const choices = $derived(tunerProfiles[instrument].tunings);
  let tuning = $state<Tuning>(untrack(() => choices[0]!));
  /** String chosen by hand, otherwise the nearest one counts. */
  let chosen = $state<number>();
  /** Strings that have been in tune, by their pitch. */
  let tuned = $state<number[]>([]);
  const strings = $derived<number[]>(tunings[tuning]);

  const tuner = new Tuner(untrack(() => instrument));
  $effect(() => () => tuner.stop());

  const target = $derived(
    tuner.frequency === undefined ? undefined : chosen === undefined ? nearestPitch(tuner.frequency, strings) : strings[chosen],
  );
  const cents = $derived(tuner.frequency && target !== undefined ? Math.round(centsFrom(target, tuner.frequency)) : undefined);
  const verdict = $derived(
    cents === undefined ? undefined : Math.abs(cents) <= IN_TUNE ? 'good' : cents < 0 ? 'low' : 'high',
  );
  const shownNote = $derived(target ?? (chosen === undefined ? undefined : strings[chosen]));

  $effect(() => {
    if (verdict !== 'good' || target === undefined || !strings.includes(target)) return;
    const pitch = target;
    const timer = setTimeout(() => {
      if (!tuned.includes(pitch)) tuned.push(pitch);
    }, SETTLED);
    return () => clearTimeout(timer);
  });

  function reset() {
    chosen = undefined;
    tuned = [];
  }
</script>

<section aria-label={t.tuner.title}>
  {#if choices.length > 1}
    <label>
      {t.tuner.tuning}
      <select bind:value={tuning} onchange={reset}>
        {#each choices as name (name)}<option value={name}>{t.tuner.tunings[name]}</option>{/each}
      </select>
    </label>
  {/if}

  <div class={['display', verdict, { close: cents !== undefined && Math.abs(cents) <= CLOSE }]}>
    <TunerGauge note={shownNote === undefined ? '' : pitchName(shownNote)} {cents} inTune={IN_TUNE} />
    <p role="status">
      {#if verdict}{t.tuner.verdicts[verdict]}{:else if tuner.running}{t.tuner.listening}{:else}{t.tuner.off}{/if}
    </p>
    <p class="muted">{cents === undefined ? ' ' : t.tuner.cents(cents, tuner.frequency!)}</p>
  </div>

  {#if strings.length}
    <StringPicker {strings} bind:chosen {target} {tuned} />
    <p class="muted hint">{t.tuner.stringsHint}</p>
  {:else if instrument === 'piano'}
    <div class="keys">
      <PianoDiagram keys={keyboard(1, new Set(target === undefined ? [] : [target % 12]))} label={t.tuner.key} />
    </div>
  {/if}

  {#if tuner.error}<p class="error" role="alert">{t.tuner.errors[tuner.error]}</p>{/if}
  <button class={['button', { primary: !tuner.running }]} onclick={() => (tuner.running ? tuner.stop() : tuner.start())}>
    {tuner.running ? t.tuner.stop : t.tuner.start}
  </button>
  {#if !tuner.running}<p class="muted hint">{t.tuner.privacy}</p>{/if}
</section>

<style>
  section { display: grid; gap: 1rem; }
  .display { display: grid; gap: 0.25rem; padding: 1rem; text-align: center; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); }
  /* The color says how far it is, the scale in which direction. */
  .low, .high { color: var(--mark); }
  .close { color: var(--near); }
  .good { color: var(--good); border-color: var(--good); }
  [role='status'] { font-size: 1.125rem; font-weight: 600; }
  .display .muted { font-size: 0.875rem; font-variant-numeric: tabular-nums; white-space: pre; }
  .keys { width: 100%; max-width: 16rem; margin: 0 auto; }
  .hint { margin-top: -0.5rem; font-size: 0.875rem; }
</style>
