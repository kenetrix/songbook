<script lang="ts">
  import { t } from '../lib/i18n';
  import { MAX_TEMPO, MIN_TEMPO } from '../lib/music/tempo';
  import { Metronome, barLengths } from '../lib/state/metronome.svelte';
  import Icon from './Icon.svelte';
  import Pendulum from './Pendulum.svelte';

  const metronome = new Metronome();
  $effect(() => () => metronome.stop());
</script>

<section aria-label={t.metronome.title}>
  <div class="display">
    <Pendulum tempo={metronome.tempo} count={metronome.count} accent={metronome.beat === 0} />
    <div class="beats" aria-hidden="true">
      {#each { length: metronome.beatsPerBar }, i (i)}
        <span class={{ first: i === 0, now: metronome.beat === i }}>{i + 1}</span>
      {/each}
    </div>
    <div class="tempo">
      <button class="button bare" aria-label={t.metronome.slower} disabled={metronome.tempo <= MIN_TEMPO} onclick={() => metronome.setTempo(metronome.tempo - 1)}><Icon name="minus" /></button>
      <output><strong>{metronome.tempo}</strong><span class="muted">{t.metronome.unit} · {t.metronome.marking(metronome.tempo)}</span></output>
      <button class="button bare" aria-label={t.metronome.faster} disabled={metronome.tempo >= MAX_TEMPO} onclick={() => metronome.setTempo(metronome.tempo + 1)}><Icon name="plus" /></button>
    </div>
    <input
      type="range" aria-label={t.metronome.tempo} min={MIN_TEMPO} max={MAX_TEMPO}
      bind:value={() => metronome.tempo, (tempo) => metronome.setTempo(tempo)}
    />
  </div>

  <div class="bars">
    <span id="bar-label" class="muted">{t.metronome.beats}</span>
    <div class="choices" role="group" aria-labelledby="bar-label">
      {#each barLengths as beats (beats)}
        <button class="button" aria-pressed={metronome.beatsPerBar === beats} onclick={() => metronome.setBeatsPerBar(beats)}>{beats}</button>
      {/each}
    </div>
  </div>

  <div class="actions">
    <button class="button" onclick={() => metronome.tap()}>{t.metronome.tap}</button>
    <button class="button primary" onclick={() => metronome.toggle()}>
      <Icon name={metronome.running ? 'pause' : 'play'} />{metronome.running ? t.metronome.stop : t.metronome.start}
    </button>
  </div>
  <p class="muted hint">{t.metronome.tapHint}</p>
</section>

<style>
  section { display: grid; gap: 1rem; }
  .display { display: grid; gap: 1rem; padding: 1.25rem 1rem; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); }
  .beats { display: flex; justify-content: center; align-items: center; gap: 0.5rem; height: 2.5rem; }
  .beats span {
    display: grid; place-items: center; width: 2rem; height: 2rem;
    border: 2px solid var(--line); border-radius: 50%; color: var(--muted); font-size: 0.875rem; font-weight: 600;
  }
  .beats .first { border-color: var(--accent); }
  .beats .now { background: var(--ink); border-color: var(--ink); color: var(--paper); transform: scale(1.2); }
  .beats .first.now { background: var(--accent); border-color: var(--accent); }
  .tempo { display: flex; align-items: center; justify-content: center; gap: 1rem; }
  output { display: grid; min-width: 11rem; text-align: center; }
  output span { font-size: 0.875rem; }
  strong { font-size: 4rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
  input { padding: 0; border: 0; background: none; accent-color: var(--accent); }
  .bars { display: grid; gap: 0.5rem; font-size: 0.875rem; }
  .choices { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.5rem; }
  .choices .button { padding: 0; font-size: 1rem; }
  .choices [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); font-weight: 600; }
  .actions { display: grid; grid-template-columns: 1fr 2fr; gap: 0.75rem; }
  .actions .button { min-height: 3.25rem; }
  .hint { margin-top: -0.5rem; font-size: 0.875rem; }
</style>
