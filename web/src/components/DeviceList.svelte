<script lang="ts">
  import { listDevices, logoutDevice, logoutOtherDevices, type Device } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { deviceName } from '../lib/device';
  import { t } from '../lib/i18n';

  let devices = $state.raw<Device[]>([]);
  let error = $state('');

  const nameOf = (device: Device) => deviceName(device.userAgent) || t.security.unknownDevice;

  export async function reload() {
    try {
      devices = await listDevices();
      error = '';
    } catch (e) {
      error = messageOf(e);
    }
  }
  reload();

  async function logout(action: Promise<void>) {
    try {
      await action;
      await reload();
    } catch (e) {
      error = messageOf(e);
    }
  }
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}
<ul>
  {#each devices as device (device.id)}
    <li>
      <div>
        <strong>{nameOf(device)}</strong>
        <span class="muted">
          {device.current ? t.security.thisDevice : t.security.lastUsed(new Date(device.usedAt))}
        </span>
      </div>
      {#if !device.current}
        <button class="button bare danger" aria-label={t.security.logoutDevice(nameOf(device))} onclick={() => logout(logoutDevice(device.id))}>
          {t.security.logout}
        </button>
      {/if}
    </li>
  {/each}
</ul>
{#if devices.length > 1}
  <button class="button" onclick={() => logout(logoutOtherDevices())}>{t.security.logoutOthers}</button>
{/if}

<style>
  ul { list-style: none; margin: 0 0 0.75rem; padding: 0; border-top: 1px solid var(--line); }
  li { display: flex; align-items: center; justify-content: space-between; min-height: 3.5rem; border-bottom: 1px solid var(--line); }
  li div { display: grid; }
  li span { font-size: 0.875rem; }
</style>
