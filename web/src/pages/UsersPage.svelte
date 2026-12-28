<script lang="ts">
  import OneTimeLink from '../components/OneTimeLink.svelte';
  import { messageOf } from '../lib/api/client';
  import type { InviteLink, User } from '../lib/api/types';
  import { createInvite, createResetLink, deleteUser, listUsers, removeSecondFactor } from '../lib/api/users';
  import { t } from '../lib/i18n';
  import { dialog } from '../lib/state/dialog.svelte';
  import { paths } from '../lib/state/router.svelte';

  let users = $state<User[]>();
  let link = $state<{ value: InviteLink; hint: string }>();
  let error = $state('');

  async function attempt(action: () => Promise<void>) {
    error = '';
    try {
      await action();
    } catch (e) {
      error = messageOf(e);
    }
  }

  const load = async () => {
    users = await listUsers();
  };
  attempt(load);

  const invite = () =>
    attempt(async () => {
      link = { value: await createInvite(), hint: t.users.inviteHint };
    });

  const reset = (user: User) =>
    attempt(async () => {
      link = { value: await createResetLink(user.id), hint: t.users.resetHint(user.name) };
      scrollTo(0, 0);
    });

  async function turnOffSecondFactor(user: User) {
    if (!(await dialog.confirm(t.users.confirmFactorOff(user.name)))) return;
    attempt(async () => {
      await removeSecondFactor(user.id);
      await load();
    });
  }

  async function remove(user: User) {
    if (!(await dialog.confirm(t.users.confirmDelete(user.name)))) return;
    attempt(async () => {
      await deleteUser(user.id);
      await load();
    });
  }
</script>

<main class="page">
  <p class="back"><a class="button bare" href={paths.account}>{t.account.back}</a></p>
  <header>
    <h1>{t.users.title}</h1>
    <button class="button primary" onclick={invite}>{t.users.invite}</button>
  </header>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if link}{#key link}<OneTimeLink link={link.value} hint={link.hint} />{/key}{/if}

  {#if users}
    <ul>
      {#each users as user (user.id)}
        <li>
          <div>
            <strong>{user.name}</strong>
            <span class="muted">{t.users.roles[user.role]}</span>
          </div>
          {#if user.role !== 'admin'}
            <button class="button bare" onclick={() => reset(user)}>{t.users.reset}</button>
            {#if user.secondFactor}
              <button class="button bare" onclick={() => turnOffSecondFactor(user)}>{t.users.factorOff}</button>
            {/if}
            <button class="button bare danger" onclick={() => remove(user)}>{t.users.delete}</button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</main>

<style>
  .back { margin: -0.5rem -0.5rem 0.5rem; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
  ul { list-style: none; margin: 0.5rem 0 0; padding: 0; }
  li { display: flex; flex-wrap: wrap; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
  li div { flex: 1 1 10rem; display: grid; overflow-wrap: anywhere; }
  li span { font-size: 0.875rem; }
</style>
