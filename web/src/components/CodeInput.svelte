<script lang="ts">
  import { t } from '../lib/i18n';

  let { value = $bindable(), focus = false }: { value: string; focus?: boolean } = $props();
</script>

<label>
  {t.login.code}
  <input
    name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123 456"
    bind:value {@attach (node) => { if (focus) node.focus(); }}
  />
</label>

<style>
  input { font-family: var(--mono); letter-spacing: 0.1em; }
</style>
