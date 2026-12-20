<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { api, APIError } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { confirmDialog } from '$lib/confirm.svelte';
  import { lobbyTab } from '$lib/lobbyTab.svelte';
  import type { Room } from '$lib/types';
  import Icon from './Icon.svelte';
  import PlayerList from './PlayerList.svelte';
  import SettingsPanel, { type SettingsChange } from './SettingsPanel.svelte';

  let { roomData }: { roomData: Room } = $props();

  // The tabs live in RoomHeader; the active tab is shared via `lobbyTab`.
  // Start on Players each time the room (re)enters the lobby, as before.
  onMount(() => {
    lobbyTab.active = 'players';
    return () => {
      lobbyTab.settingsDirty = false;
    };
  });

  let starting = $state(false);
  let startError = $state<string | null>(null);
  let playerError = $state<string | null>(null);
  let copyHint = $state<string | null>(null);

  let settingsPanel = $state<SettingsPanel | null>(null);
  let settingsChanges = $state<SettingsChange[]>([]);
  let settingsError = $state<string | null>(null);
  let settingsSaving = $state(false);

  let nameDraft = $state('');
  let nameSaving = $state(false);
  let nameError = $state<string | null>(null);
  let visibilitySaving = $state(false);
  let visibilityError = $state<string | null>(null);

  const isLeader = $derived(auth.user?.id === roomData.leader_id);
  const isRandom = $derived(roomData.settings.game_mode === 'random');
  const shareLink = $derived(
    roomData.code
      ? `${$page.url.origin}/room/${roomData.id}?code=${roomData.code}`
      : `${$page.url.origin}/room/${roomData.id}`,
  );
  const spectating = $derived(roomData.players.filter((p) => p.spectating).length);
  const playing = $derived(roomData.players.length - spectating);
  const leaderName = $derived(
    roomData.players.find((p) => p.user.id === roomData.leader_id)?.user.username ?? 'The leader',
  );

  $effect(() => {
    // Sync local draft when server-side name changes (and we aren't editing).
    if (document.activeElement?.id !== 'room-name-input') {
      nameDraft = roomData.name ?? '';
    }
  });

  async function saveName() {
    if ((roomData.name ?? '') === nameDraft.trim()) return;
    nameSaving = true;
    nameError = null;
    try {
      await api.updateRoomInfo(roomData.id, { name: nameDraft.trim() });
    } catch (e) {
      nameError = e instanceof APIError ? e.message : String(e);
    } finally {
      nameSaving = false;
    }
  }

  async function toggleVisibility(e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    const next = target.checked;
    visibilitySaving = true;
    visibilityError = null;
    try {
      await api.updateRoomInfo(roomData.id, { is_public: next });
    } catch (err) {
      visibilityError = err instanceof APIError ? err.message : String(err);
      // Revert checkbox state on failure
      target.checked = !next;
    } finally {
      visibilitySaving = false;
    }
  }

  async function startSelecting() {
    if (lobbyTab.settingsDirty) {
      const proceed = await confirmDialog({
        title: 'Discard unsaved settings?',
        body: 'You have unsaved settings changes. Starting now will discard them.',
        confirmLabel: 'Discard & start',
        danger: true,
      });
      if (!proceed) {
        lobbyTab.active = 'settings';
        return;
      }
    }
    starting = true;
    startError = null;
    try {
      // Random mode skips picking entirely — the server fills the queue
      // with chart picks when the room enters the playing phase.
      await api.changePhase(roomData.id, isRandom ? 'playing' : 'selecting');
    } catch (e) {
      startError = e instanceof APIError ? e.message : String(e);
    } finally {
      starting = false;
    }
  }

  async function discardSettings() {
    const ok = await confirmDialog({
      title: 'Discard unsaved settings?',
      body: 'Your changes will be reset to the saved settings.',
      confirmLabel: 'Discard',
      danger: true,
    });
    if (ok) settingsPanel?.discard();
  }

  async function promote(userId: string, username: string) {
    const ok = await confirmDialog({
      title: `Make ${username} the leader?`,
      body: 'They will take over control of the room.',
      confirmLabel: 'Promote',
    });
    if (!ok) return;
    playerError = null;
    try {
      await api.promotePlayer(roomData.id, userId);
    } catch (e) {
      playerError = e instanceof APIError ? e.message : String(e);
    }
  }

  async function kick(userId: string, username: string) {
    const ok = await confirmDialog({
      title: `Kick ${username}?`,
      body: 'They will be removed from the room.',
      confirmLabel: 'Kick',
      danger: true,
    });
    if (!ok) return;
    playerError = null;
    try {
      await api.kickPlayer(roomData.id, userId);
    } catch (e) {
      playerError = e instanceof APIError ? e.message : String(e);
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      copyHint = `${label} copied`;
      setTimeout(() => (copyHint = null), 1500);
    } catch {
      copyHint = 'copy failed';
      setTimeout(() => (copyHint = null), 1500);
    }
  }

  const minPlayers = $derived(isRandom ? 1 : 2);
  const tooFew = $derived(roomData.players.length < minPlayers);
  const bracketsSpec = $derived(
    roomData.settings.guess_brackets_seconds.join(' · ') + ' s',
  );
</script>

<!-- catalogue roundel: the room code as a catalogue number -->
{#snippet roundel(size: number, ink: string, print: string)}
  <svg class="roundel" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="24" fill={ink} />
    <circle cx="24" cy="24" r="19" fill="none" stroke={print} stroke-width="1" />
    <circle cx="24" cy="24" r="15" fill="none" stroke={print} stroke-width="3" />
    <circle cx="24" cy="24" r="11" fill="none" stroke={print} stroke-width="1" />
    <circle cx="24" cy="24" r="3" fill={print} />
  </svg>
{/snippet}

{#snippet specs()}
  <dl class="specs">
    <dt>Mode</dt>
    <dd>{isRandom ? 'Random' : 'Classic'}</dd>
    <dt>Songs</dt>
    <dd>
      {isRandom
        ? `${roomData.settings.random_song_count} random`
        : `${roomData.settings.songs_per_player} per player`}
    </dd>
    <dt>Brackets</dt>
    <dd>{bracketsSpec}</dd>
    <dt>Round limit</dt>
    <dd>{roomData.settings.round_max_seconds} s</dd>
    <dt>Players</dt>
    <dd>{playing}{spectating ? ` + ${spectating} spectating` : ''}</dd>
  </dl>
{/snippet}

<!-- The page's <main> doubles as the lobby tab panel (tabs live in RoomHeader). -->
<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
<main
  class="wrap"
  id="lobby-panel"
  role="tabpanel"
  aria-labelledby="lobby-tab-{lobbyTab.active}"
  data-phase="lobby"
>
  <div hidden={lobbyTab.active !== 'players'}>
    <div class="lobby-grid">
      <section aria-labelledby="pl-h">
        <div class="sect-h">
          <h2 id="pl-h">Players</h2>
          <span class="side num"
            >{playing} playing{spectating ? ` · ${spectating} spectating` : ''}</span
          >
        </div>
        <PlayerList
          players={roomData.players}
          leaderId={roomData.leader_id}
          highlightUserId={auth.user?.id ?? null}
          roomId={roomData.id}
          showLeaderActions={isLeader}
          onPromote={promote}
          onKick={kick}
        />
        {#if playerError}
          <p class="field-err" role="alert"><Icon name="alert" size="sm" />{playerError}</p>
        {/if}
      </section>

      <aside class="side-stack" aria-label="Room">
        <section>
          <div class="sect-h"><h2>Room</h2></div>
          {#if isLeader}
            <label class="label" for="room-name-input">Room name</label>
            <form
              class="link-row"
              onsubmit={(e) => {
                e.preventDefault();
                saveName();
              }}
            >
              <input
                id="room-name-input"
                class="input"
                class:err={nameError}
                placeholder="Untitled room"
                maxlength="64"
                bind:value={nameDraft}
                disabled={nameSaving}
                onblur={saveName}
              />
              {#if (roomData.name ?? '') !== nameDraft.trim()}
                <button type="submit" class="btn btn-cream" disabled={nameSaving}>
                  {nameSaving ? 'Saving…' : 'Save'}
                </button>
              {/if}
            </form>
            {#if nameError}
              <p class="field-err" role="alert"><Icon name="alert" size="sm" />{nameError}</p>
            {/if}
          {:else}
            <span class="label">Room name</span>
            <p class="room-name">{roomData.name ?? 'Untitled room'}</p>
          {/if}
          <div class="pub">
            <label class="switch">
              <input
                type="checkbox"
                checked={roomData.is_public}
                disabled={!isLeader || visibilitySaving}
                onchange={toggleVisibility}
              />
              <span
                ><span class="t">Public</span><span class="d"
                  >Show in the public browser on the home page.</span
                ></span
              >
            </label>
            {#if visibilityError}
              <p class="field-err" role="alert">
                <Icon name="alert" size="sm" />{visibilityError}
              </p>
            {/if}
          </div>
        </section>

        <section class="flood" data-phase="lobby" aria-label="Invite">
          {#if roomData.code}
            <div class="cat-code">
              {@render roundel(64, 'var(--ink)', 'var(--tangerine)')}
              <div>
                <span class="sr">Join code</span><span class="code"
                  ><span class="pre" aria-hidden="true">SLOMP–</span>{roomData.code}</span
                >
              </div>
            </div>
            <div class="copy-row">
              <button type="button" class="btn btn-ink" onclick={() => copy(roomData.code!, 'Code')}>
                <Icon name="copy" size="sm" />Copy code
              </button>
            </div>
          {:else}
            <div class="cat-code">
              {@render roundel(64, 'var(--ink)', 'var(--tangerine)')}
              <div>
                <p class="nocode">
                  This room is publicly listed. Anyone can join from the home page browser.
                </p>
              </div>
            </div>
          {/if}
          <hr class="rule" />
          <label class="label on-flood" for="ilink">
            {roomData.is_public ? 'Direct link' : 'Invite link (one-click join)'}
          </label>
          <div class="link-row">
            <input
              id="ilink"
              class="input ink-input"
              readonly
              value={shareLink}
              onclick={(e) => e.currentTarget.select()}
            />
            <button type="button" class="btn btn-ink" onclick={() => copy(shareLink, 'Link')}>
              <Icon name="link" size="sm" />Copy
            </button>
          </div>
          {#if !roomData.is_public}
            <p class="hint strong">
              Friends opening this link will be added to the room automatically.
            </p>
          {/if}
          <p class="copied" aria-live="polite">{copyHint ?? ''}</p>
        </section>
      </aside>
    </div>
  </div>

  <!-- Kept mounted while hidden so unsaved edits survive tab switches. -->
  <div hidden={lobbyTab.active !== 'settings'}>
    <SettingsPanel
      bind:this={settingsPanel}
      {roomData}
      readonly={!isLeader}
      bind:dirty={lobbyTab.settingsDirty}
      bind:changes={settingsChanges}
      bind:error={settingsError}
      bind:saving={settingsSaving}
    />
  </div>

  <div hidden={lobbyTab.active !== 'start'}>
    {#if isLeader}
      <div class="start">
        <div class="flood" data-phase="lobby">
          <div>
            <h2>Start the game</h2>
            <p class="start-copy">
              {#if isRandom}
                Random mode: as soon as you start, the server draws {roomData.settings
                  .random_song_count} popular tracks and the game begins — no song selection phase.
              {:else}
                Once you start, players pick their songs in the next phase. Make sure your settings
                look right under the Settings tab.
              {/if}
            </p>
          </div>
          <div>
            {#if tooFew}
              <button type="button" class="btn btn-lg btn-ink too-few" disabled>
                Need at least 2 players
              </button>
              <p class="hint start-hint">
                Solo games have no one to guess. Share the {roomData.code ? 'code' : 'link'} to get
                someone in.
              </p>
            {:else}
              <button
                type="button"
                class="btn btn-lg btn-ink"
                disabled={starting}
                onclick={startSelecting}
              >
                {starting ? 'Starting…' : isRandom ? 'Start the game' : 'Start song selection'}
                <svg class="i sm" viewBox="0 0 24 24" aria-hidden="true"
                  ><path d="m12 5 7 7-7 7" /><path d="M5 12h14" /></svg
                >
              </button>
            {/if}
            {#if startError}
              <p class="start-err" role="alert"><Icon name="alert" size="sm" />{startError}</p>
            {/if}
          </div>
        </div>
        <div class="aside">
          {#if lobbyTab.settingsDirty}
            <div class="warnbox" role="status">
              <Icon name="alert" />
              <div>
                <b>You have unsaved settings changes.</b>
                <p>Save them in the Settings tab first, or starting will discard them.</p>
                <button
                  type="button"
                  class="btn btn-sm btn-line goto"
                  onclick={() => (lobbyTab.active = 'settings')}>Go to Settings</button
                >
              </div>
            </div>
          {/if}
          <h3 class="game-h">This game</h3>
          {@render specs()}
        </div>
      </div>
    {:else}
      <div class="start">
        <div class="flood" data-phase="lobby">
          <h2>Waiting for the leader</h2>
          <p>
            {leaderName} starts the game. They control when it begins{isRandom
              ? ' — the game starts as soon as they do.'
              : " — you'll pick your songs as soon as they do."}
          </p>
          <div class="indet on-flood-indet"><i></i></div>
        </div>
        <div class="aside">
          <h3 class="game-h">This game</h3>
          {@render specs()}
        </div>
      </div>
    {/if}
  </div>
</main>

{#if isLeader && lobbyTab.active === 'settings' && (lobbyTab.settingsDirty || settingsError || settingsSaving)}
  <div class="savebar" role="region" aria-label="Unsaved changes">
    <div class="wrap">
      <p class="msg" aria-live="polite">
        {#if settingsError}
          <span class="err"><Icon name="alert" size="sm" />{settingsError}</span>
        {:else if settingsChanges.length > 0}
          <span class="num">{settingsChanges.length}</span>
          unsaved change{settingsChanges.length === 1 ? '' : 's'}<span class="lbl-sm-hide">
            {' · '}
            {#if settingsChanges.length === 1}
              {settingsChanges[0].label}{#if settingsChanges[0].detail}{' '}<span class="num"
                  >{settingsChanges[0].detail}</span
                >{/if}
            {:else}
              {settingsChanges.map((c) => c.label).join(', ')}
            {/if}
          </span>
        {:else}
          Saving…
        {/if}
      </p>
      <button
        type="button"
        class="btn btn-onphase"
        disabled={settingsSaving}
        onclick={discardSettings}>Discard</button
      >
      <button
        type="button"
        class="btn btn-ink"
        disabled={settingsSaving}
        onclick={() => settingsPanel?.save()}
      >
        <Icon name="check" size="sm" />{settingsSaving ? 'Saving…' : 'Save settings'}
      </button>
    </div>
  </div>
{/if}

<style>
  .room-name {
    font-size: 1.25rem;
    font-weight: 600;
  }
  .pub {
    margin-top: calc(3 * var(--m));
  }
  .copy-row {
    display: flex;
    gap: var(--m);
    margin-top: calc(2.5 * var(--m));
  }
  .nocode {
    font-weight: 600;
    max-width: 36ch;
  }
  .rule {
    border: 0;
    border-top: 2px solid var(--ink);
    margin: calc(3 * var(--m)) 0 calc(2.5 * var(--m));
  }
  .label.on-flood {
    color: var(--ink);
  }
  .ink-input {
    background: var(--ink);
    border-color: var(--ink);
    min-width: 0;
  }
  .hint.strong {
    font-weight: 500;
  }
  .copied {
    margin-top: var(--m);
    font-weight: 600;
    min-height: 1.4em;
  }
  .start-copy {
    margin-top: calc(1.5 * var(--m));
  }
  .too-few:disabled {
    color: var(--ink);
    border-color: var(--ink);
  }
  .start-hint {
    margin-top: calc(1.5 * var(--m));
  }
  .start-err {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-top: calc(1.5 * var(--m));
    font-weight: 700;
    font-size: 0.9375rem;
  }
  .goto {
    margin-top: calc(1.5 * var(--m));
  }
  .game-h {
    font-size: 1.125rem;
    margin-top: var(--m);
  }
  .on-flood-indet {
    background: rgba(21, 19, 17, 0.25);
  }
  .on-flood-indet i {
    background: var(--ink);
  }
  .savebar .err {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .savebar .btn:disabled {
    color: var(--ink);
    border-color: var(--ink);
  }
</style>
