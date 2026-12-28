<script lang="ts">
  import { t } from '../lib/i18n';
  import { modal } from '../lib/modal';
  import { dialog } from '../lib/state/dialog.svelte';
</script>

{#if dialog.question}
  <!-- Escape is handled by the browser through oncancel; the click handler only covers the backdrop. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <dialog
    class="modal"
    {@attach modal}
    aria-labelledby="dialog-title"
    oncancel={(e) => {
      e.preventDefault();
      dialog.answer(false);
    }}
    onclick={(e) => e.target === e.currentTarget && dialog.answer(false)}
  >
    <div class="body">
      <h2 id="dialog-title">{dialog.question.title}</h2>
      {#if dialog.question.text}<p class="muted">{dialog.question.text}</p>{/if}
      <div class="actions">
        <button class="button" onclick={() => dialog.answer(false)}>{t.cancel}</button>
        <button class="button destructive" onclick={() => dialog.answer(true)}>{dialog.question.confirm}</button>
      </div>
    </div>
  </dialog>
{/if}

<style>
  .body { display: grid; gap: 0.75rem; padding: 1.25rem; }
  h2 { font-size: 1.125rem; line-height: 1.3; overflow-wrap: anywhere; }
  .destructive { background: var(--danger); color: var(--paper); border-color: var(--danger); font-weight: 600; }
</style>
