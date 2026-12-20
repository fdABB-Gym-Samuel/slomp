<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { confirmDialog } from '$lib/confirm.svelte';
  import { lobbyTab, type LobbyTab } from '$lib/lobbyTab.svelte';
  import type { Room } from '$lib/types';
  import Icon from './Icon.svelte';

  let { roomData }: { roomData: Room } = $props();

  async function leave() {
    const ok = await confirmDialog({
      title: 'Leave this room?',
      body: 'You will lose your name and score for this room.',
      confirmLabel: 'Leave',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.leaveRoom(roomData.id);
    } catch {}
    auth.clear();
    goto('/');
  }

  const phaseLabels: Record<Room['status'], string> = {
    lobby: 'Lobby',
    selecting: 'Choosing songs',
    playing: 'In game',
    results: 'Results',
  };
  // The stylesheet keys phase tokens on the prototype's names.
  const phaseKeys: Record<Room['status'], string> = {
    lobby: 'lobby',
    selecting: 'picking',
    playing: 'playing',
    results: 'results',
  };

  const isLeader = $derived(auth.user?.id === roomData.leader_id);

  // Catalogue line: SLOMP-<code> · <mode> · <song count>. Public rooms have
  // no join code, so that part is dropped rather than faked.
  const catalogue = $derived.by(() => {
    const s = roomData.settings;
    const parts: string[] = [];
    if (roomData.code) parts.push(`SLOMP-${roomData.code}`);
    parts.push(s.game_mode === 'random' ? 'Random' : 'Classic');
    parts.push(
      s.game_mode === 'random'
        ? `${s.random_song_count} ${s.random_song_count === 1 ? 'song' : 'songs'}`
        : `${s.songs_per_player} per player`,
    );
    return parts.join(' · ');
  });

  const tabs: { id: LobbyTab; label: string }[] = [
    { id: 'players', label: 'Players' },
    { id: 'settings', label: 'Settings' },
    { id: 'start', label: 'Start' },
  ];

  let tabEls = $state<HTMLButtonElement[]>([]);

  // Arrow keys move between tabs (WAI-ARIA tabs pattern, automatic activation).
  function onTabKey(e: KeyboardEvent, i: number) {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    lobbyTab.active = tabs[next].id;
    tabEls[next]?.focus();
  }
</script>

<header class="band" data-phase={phaseKeys[roomData.status]}>
  <div class="wrap band-in">
    <span class="wordmark">slomp</span>
    <div class="band-room">
      <h1>{roomData.name || 'Untitled room'}</h1>
      <span class="cat">{catalogue}</span>
    </div>
    <div class="band-meta">
      {#if roomData.is_public}
        <span class="pill hide-sm">Public</span>
      {/if}
      <span class="pill solid"><span class="dot"></span>{phaseLabels[roomData.status]}</span>
      <button type="button" class="btn btn-sm btn-onphase" aria-label="Leave room" onclick={leave}>
        <Icon name="out" size="sm" /><span class="lbl-sm-hide">Leave</span>
      </button>
    </div>
  </div>
  {#if roomData.status === 'lobby'}
    <div class="wrap">
      <div class="tabs" role="tablist" aria-label="Lobby sections">
        {#each tabs as tab, i (tab.id)}
          {@const selected = lobbyTab.active === tab.id}
          <button
            bind:this={tabEls[i]}
            type="button"
            class="tab"
            role="tab"
            id="lobby-tab-{tab.id}"
            aria-controls="lobby-panel"
            aria-selected={selected}
            tabindex={selected ? 0 : -1}
            onclick={() => (lobbyTab.active = tab.id)}
            onkeydown={(e) => onTabKey(e, i)}
          >
            {tab.label}
            {#if tab.id === 'players'}
              <span class="count">{roomData.players.length}</span>
            {:else if tab.id === 'settings' && isLeader && lobbyTab.settingsDirty}
              <span class="unsaved" title="Unsaved changes"></span><span class="sr">unsaved changes</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  {/if}
</header>
