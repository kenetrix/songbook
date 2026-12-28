<script lang="ts">
  import Icon from './Icon.svelte';

  interface Props {
    /** The current value as it is shown. */
    value: string;
    less: string;
    more: string;
    canLess: boolean;
    canMore: boolean;
    onstep: (step: 1 | -1) => void;
  }

  /** Changes a value in steps with two buttons. */
  let { value, less, more, canLess, canMore, onstep }: Props = $props();
</script>

<div class="stepper">
  <button type="button" class="button bare" aria-label={less} disabled={!canLess} onclick={() => onstep(-1)}><Icon name="minus" /></button>
  <output>{value}</output>
  <button type="button" class="button bare" aria-label={more} disabled={!canMore} onclick={() => onstep(1)}><Icon name="plus" /></button>
</div>

<style>
  .stepper { display: inline-flex; align-items: center; border: 1px solid var(--line); border-radius: var(--radius); }
  output { min-width: 2.25rem; text-align: center; font-variant-numeric: tabular-nums; }
</style>
