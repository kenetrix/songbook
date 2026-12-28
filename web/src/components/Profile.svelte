<script lang="ts">
  import { changeProfile } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { userTitles, type User } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { connection } from '../lib/state/connection.svelte';
  import { session } from '../lib/state/session.svelte';
  import InlineEdit from './InlineEdit.svelte';

  /** How others see the user. */
  let { user }: { user: User } = $props();
  const shownName = $derived(user.displayName || user.name);
  let error = $state('');
  let busy = $state(false);

  async function save(change: Partial<Pick<User, 'displayName' | 'title'>>) {
    session.start(await changeProfile({ displayName: user.displayName, title: user.title, ...change }));
  }

  async function saveTitle(title: User['title']) {
    busy = true;
    error = '';
    try {
      await save({ title });
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<div class="profile">
  <span class="avatar" aria-hidden="true">{[...shownName][0]?.toUpperCase()}</span>
  <div class="text">
    <!-- An empty field shows the user name that applies then. -->
    <div class="name">
      <InlineEdit
        value={shownName} label={t.account.displayName} action={t.account.changeDisplayName} placeholder={user.name}
        maxlength={50} disabled={connection.offline} onsave={(displayName) => save({ displayName })}
      />
    </div>
    <div class="muted">{t.users.roles[user.role]}</div>
    {#if !connection.offline}
      <select
        class={{ none: !user.title }} aria-label={t.account.userTitle} disabled={busy}
        bind:value={() => user.title, (title) => saveTitle(title)}
      >
        <option value="">{user.title ? t.account.withoutTitle : t.account.noTitle}</option>
        {#each userTitles as title (title)}<option value={title}>{t.users.titles[title]}</option>{/each}
      </select>
    {:else if user.title}
      <div class="title">{t.users.titles[user.title]}</div>
    {/if}
  </div>
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<style>
  .profile { display: flex; align-items: center; gap: 0.875rem; margin: 1rem 0 1.25rem; }
  .text { flex: 1; display: grid; gap: 0.125rem; min-width: 0; line-height: 1.3; overflow-wrap: anywhere; }
  .name { font-size: 1.125rem; font-weight: 700; }
  .muted { font-size: 0.875rem; }
  .title, select { color: var(--mark); font-size: 1rem; line-height: 1.3; }
  /* Looks like the text above, with an arrow. Browsers indent the text by 4 pixels. As wide as the chosen title where browsers support it. */
  select { justify-self: start; width: auto; min-height: 1.75rem; margin-left: -4px; padding: 0; border: 0; background: none; cursor: pointer; field-sizing: content; }
  .none { color: var(--muted); }
  option { color: var(--ink); background: var(--raised); }
  .avatar {
    flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 50%;
    font-size: 1.25rem; font-weight: 700; background: var(--action); color: var(--on-action);
  }
</style>
