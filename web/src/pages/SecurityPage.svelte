<script lang="ts">
  import DeviceList from '../components/DeviceList.svelte';
  import PageBar from '../components/PageBar.svelte';
  import PasswordForm from '../components/PasswordForm.svelte';
  import SecondFactorForm from '../components/SecondFactorForm.svelte';
  import SsoLinkForm from '../components/SsoLinkForm.svelte';
  import { messageOf, ApiError } from '../lib/api/client';
  import { getSsoInfo, takeSsoError, type SsoInfo } from '../lib/api/sso';
  import { t } from '../lib/i18n';
  import { paths } from '../lib/state/router.svelte';

  let devices: DeviceList;
  let sso = $state.raw<SsoInfo>();
  let error = $state('');

  const code = takeSsoError();
  if (code) error = messageOf(new ApiError({ code }));
  getSsoInfo().then((info) => (sso = info), (e) => (error ||= messageOf(e)));
</script>

<main class="page">
  <PageBar back={paths.account} backLabel={t.account.title} heading={t.security.title} />
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if sso?.enabled}
    <section>
      <h2>{t.sso.linkTitle(sso.name)}</h2>
      <SsoLinkForm info={sso} />
    </section>
  {/if}
  <section>
    <h2>{t.security.factorTitle}</h2>
    <SecondFactorForm />
  </section>
  <section>
    <h2>{t.security.devices}</h2>
    <DeviceList bind:this={devices} />
  </section>
  <section>
    <h2>{t.security.passwordTitle}</h2>
    <PasswordForm onchanged={() => devices.reload()} />
  </section>
</main>

<style>
  section { margin-top: 2rem; max-width: 30rem; }
  h2 { font-size: 1.125rem; margin-bottom: 0.75rem; }
</style>
