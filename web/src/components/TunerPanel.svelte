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

  /** Size of the place for the strings or keys. */
  let width = $state(0);
  let height = $state(0);

  function reset() {
    chosen = undefined;
    tuned = [];
  }
</script>

<section aria-label={t.tuner.title}>
  <div class={['display', verdict, { close: cents !== undefined && Math.abs(cents) <= CLOSE }]}>
    <TunerGauge note={shownNote === undefined ? '' : pitchName(shownNote)} {cents} inTune={IN_TUNE} />
    <p role="status">
      {#if verdict}
        {t.tuner.verdicts[verdict]} <span class="muted">{t.tuner.cents(cents!, tuner.frequency!)}</span>
      {:else if tuner.running}{t.tuner.listening}{/if}
    </p>
  </div>

  {#if strings.length || instrument === 'piano'}
    <div class="picker" bind:clientWidth={width} bind:clientHeight={height}>
      {#if strings.length}
        <StringPicker {strings} bind:chosen {target} {tuned} />
      {:else}
        <PianoDiagram
          keys={keyboard(1, new Set(target === undefined ? [] : [target % 12]))} label={t.tuner.key}
          ratio={width && height ? height / width : undefined}
        />
      {/if}
    </div>
  {/if}

  {#if tuner.error}<p class="error" role="alert">{t.tuner.errors[tuner.error]}</p>{/if}
  <div class="controls">
    {#if choices.length > 1}
      <select aria-label={t.tuner.tuning} bind:value={tuning} onchange={reset}>
        {#each choices as name (name)}<option value={name}>{t.tuner.tunings[name]}</option>{/each}
      </select>
    {/if}
    <button class={['button', { primary: !tuner.running }]} onclick={() => (tuner.running ? tuner.stop() : tuner.start())}>
      {tuner.running ? t.tuner.stop : t.tuner.start}
    </button>
  </div>
</section>

<style>
  /* Everything grows with the screen, but only as far as it looks natural. The gaps share the rest. */
  section { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; min-height: 0; }
  .display { flex: 1 1 15.5rem; max-height: 40dvh; }
  .picker { flex: 3 1 7rem; max-height: 26dvh; }
  .display, .picker { min-height: 0; }
  .controls { display: flex; gap: 0.75rem; padding: 1rem 0.75rem; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); }
  .controls select { flex: 1; min-width: 0; background: var(--paper); text-overflow: ellipsis; }
  .controls :is(select, .button) { min-height: 3.5rem; }
  .controls .button { flex: 0 0 auto; min-width: 6.25rem; }
  .controls .button:only-child { flex: 1; }
  .display { display: flex; flex-direction: column; justify-content: center; padding: 0.75rem; text-align: center; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); }
  /* The color says how far it is, the scale in which direction. */
  .low, .high { color: var(--mark); }
  .close { color: var(--near); }
  .good { color: var(--good); border-color: var(--good); }
  /* Keeps its height while empty, so that nothing jumps. */
  [role='status'] { min-height: 1.5rem; font-weight: 600; }
  .display .muted { font-size: 0.875rem; font-weight: 400; font-variant-numeric: tabular-nums; }
  @media (max-height: 36rem) {
    section { gap: 0.75rem; }
    .display, .picker { max-height: none; }
    .controls { padding: 0; border: 0; background: none; }
    .controls :is(select, .button) { min-height: 2.75rem; }
    .controls select { background: var(--raised); }
  }
</style>
