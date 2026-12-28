<script lang="ts">
  import { messageOf } from '../lib/api/client';

  interface Props {
    value: string;
    label: string;
    /** Describes the action of tapping the text. */
    action: string;
    placeholder?: string;
    maxlength: number;
    disabled: boolean;
    /** Throws if the text is not accepted. */
    onsave: (text: string) => Promise<void>;
  }

  /** A text that turns into a field when tapped, in the same place and font. */
  let { value, label, action, placeholder, maxlength, disabled, onsave }: Props = $props();

  let editing = $state(false);
  let text = $state('');
  let error = $state('');
  let busy = false;

  function edit() {
    text = value;
    editing = true;
  }

  function cancel() {
    editing = false;
    error = '';
  }

  /** Runs on Enter and when the field loses the focus. */
  async function save() {
    if (!editing || busy) return;
    if (text.trim() === value) return cancel();
    busy = true;
    try {
      await onsave(text);
      cancel();
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  function selectAll(input: HTMLInputElement) {
    input.focus();
    input.select();
  }
</script>

{#if editing}
  <input
    {@attach selectAll} aria-label={label} {placeholder} {maxlength} enterkeyhint="done" autocomplete="off"
    bind:value={text} onblur={save}
    onkeydown={(e) => {
      if (e.key === 'Enter') save();
      else if (e.key === 'Escape') cancel();
    }}
  />
{:else if disabled}
  <span>{value}</span>
{:else}
  <button type="button" title={action} onclick={edit}>{value}</button>
{/if}
{#if error}<span class="error" role="alert">{error}</span>{/if}

<style>
  /* The dotted line shows that the text can be changed. */
  button {
    position: relative; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
    text-decoration: underline dotted var(--muted) 1px; text-underline-offset: 0.25em;
  }
  /* A larger area to tap than the text itself. */
  button::after { content: ''; position: absolute; inset: -0.375rem -0.75rem; }
  /* Takes the place of the text, so that nothing moves. */
  input {
    width: 100%; max-width: 24rem; min-height: 0; height: 1.3em; padding: 0; border: 0; border-radius: 0; outline: 0;
    box-shadow: 0 2px var(--accent); background: none; color: inherit; font: inherit;
  }
</style>
