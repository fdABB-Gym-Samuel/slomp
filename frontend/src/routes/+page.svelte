<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api, APIError } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { wsBase } from '$lib/url';
  import type { PublicRoom, RoomStatus } from '$lib/types';
  import Icon from '$lib/components/Icon.svelte';

  type ModalAction =
    | { kind: 'create' }
    | { kind: 'join_code'; code: string }
    | { kind: 'join_public'; id: string };

  const USERNAME_KEY = 'slomp:lastUsername';

  let joinCode = $state('');
  let error = $state<string | null>(null);

  let publicRooms = $state<PublicRoom[] | null>(null);
  let publicError = $state<string | null>(null);
  let publicLoading = $state(false);

  let modal = $state<ModalAction | null>(null);
  let modalUsername = $state('');
  let modalSubmitting = $state(false);
  let modalError = $state<string | null>(null);

  // Status ink chips keep their own colours on the home table: they label
  // rooms, not the current phase.
  const STAGE_BADGE: Record<RoomStatus, { label: string; cls: string }> = {
    lobby: { label: 'Lobby', cls: 'lobby' },
    selecting: { label: 'Picking', cls: 'picking' },
    playing: { label: 'Playing', cls: 'playing' },
    results: { label: 'Results', cls: 'results' },
  };

  function songsLabel(r: PublicRoom): string {
    return r.game_mode === 'random' ? `${r.random_song_count}` : `${r.songs_per_player} each`;
  }

  function songsLabelLong(r: PublicRoom): string {
    if (r.game_mode === 'random') {
      return `${r.random_song_count} ${r.random_song_count === 1 ? 'song' : 'songs'}`;
    }
    return `${r.songs_per_player} ${r.songs_per_player === 1 ? 'song' : 'songs'} each`;
  }

  function onCodeInput(e: Event) {
    joinCode = (e.currentTarget as HTMLInputElement).value.toUpperCase();
  }

  function onModalKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && !modalSubmitting) {
      e.preventDefault();
      closeModal();
    }
  }

  // Tick `now` once a second so the public-rooms cleanup countdown updates.
  // Only runs while at least one room is in the cleanup window — otherwise
  // we'd re-render the page every second for nothing.
  let now = $state(Date.now() / 1000);
  $effect(() => {
    const needsTicker = (publicRooms ?? []).some((r) => r.cleanup_at !== null);
    if (!needsTicker) return;
    const id = setInterval(() => (now = Date.now() / 1000), 500);
    return () => clearInterval(id);
  });

  function cleanupSeconds(at: number): number {
    return Math.max(0, Math.ceil(at - now));
  }

  function openModal(action: ModalAction) {
    modal = action;
    modalUsername = localStorage.getItem(USERNAME_KEY) ?? '';
    modalError = null;
  }

  function closeModal() {
    modal = null;
    modalSubmitting = false;
    modalError = null;
  }

  async function submitModal(e: Event) {
    e.preventDefault();
    if (modal === null) return;
    const name = modalUsername.trim();
    if (name.length < 3 || name.length > 32) {
      modalError = 'Name must be 3–32 characters.';
      return;
    }
    modalSubmitting = true;
    modalError = null;
    try {
      let room;
      if (modal.kind === 'create') {
        room = await api.createRoom(name);
      } else if (modal.kind === 'join_code') {
        room = await api.joinByCode(modal.code, name);
      } else {
        room = await api.joinRoom(modal.id, name);
      }
      localStorage.setItem(USERNAME_KEY, name);
      // refresh /me so the auth store has the canonical id+username
      await auth.refresh();
      goto(`/room/${room.id}`);
    } catch (err) {
      modalError = err instanceof APIError ? err.message : String(err);
      modalSubmitting = false;
    }
  }

  function startCreate() {
    openModal({ kind: 'create' });
  }

  function startJoinByCode(e: Event) {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    openModal({ kind: 'join_code', code });
  }

  function startJoinPublic(id: string) {
    openModal({ kind: 'join_public', id });
  }

  // Live updates over WS. The /lobby/ws endpoint sends an initial snapshot
  // and then `public_room_upsert` / `public_room_removed` deltas as rooms
  // change. We still keep `loadPublicRooms` as a manual REST fallback in
  // case the WS path is ever unavailable.
  let lobbyWs: WebSocket | null = null;
  let lobbyReconnect: ReturnType<typeof setTimeout> | null = null;
  let lobbyPing: ReturnType<typeof setInterval> | null = null;

  function openLobbyWs() {
    const ws = new WebSocket(`${wsBase()}/lobby/ws`);
    lobbyWs = ws;

    ws.onmessage = (e) => {
      try {
        handleLobbyEvent(JSON.parse(e.data));
      } catch (err) {
        console.error('lobby ws parse error', err);
      }
    };
    ws.onclose = () => {
      lobbyWs = null;
      if (lobbyPing) {
        clearInterval(lobbyPing);
        lobbyPing = null;
      }
      lobbyReconnect = setTimeout(openLobbyWs, 1500);
    };
    ws.onopen = () => {
      lobbyPing = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping', payload: {} }));
        }
      }, 25000);
    };
  }

  function closeLobbyWs() {
    if (lobbyReconnect) {
      clearTimeout(lobbyReconnect);
      lobbyReconnect = null;
    }
    if (lobbyPing) {
      clearInterval(lobbyPing);
      lobbyPing = null;
    }
    lobbyWs?.close();
    lobbyWs = null;
  }

  function handleLobbyEvent(ev: { type: string; payload: any }) {
    switch (ev.type) {
      case 'public_rooms_snapshot':
        publicRooms = ev.payload.rooms as PublicRoom[];
        publicError = null;
        break;
      case 'public_room_upsert': {
        const r = ev.payload as PublicRoom;
        const list = publicRooms ?? [];
        const idx = list.findIndex((x) => x.id === r.id);
        publicRooms =
          idx >= 0
            ? list.map((x, i) => (i === idx ? r : x))
            : [r, ...list];
        break;
      }
      case 'public_room_removed': {
        if (publicRooms === null) break;
        publicRooms = publicRooms.filter((r) => r.id !== ev.payload.id);
        break;
      }
    }
  }

  async function loadPublicRooms() {
    publicLoading = true;
    publicError = null;
    try {
      publicRooms = await api.listPublicRooms();
    } catch (e) {
      publicError = e instanceof APIError ? e.message : String(e);
    } finally {
      publicLoading = false;
    }
  }

  onMount(() => {
    openLobbyWs();
    // Share-link forwarding: /?code=ABC123 (set by the room page when an
    // anon visitor follows a share link) auto-opens the join modal.
    const url = new URL(location.href);
    const sharedCode = url.searchParams.get('code');
    if (sharedCode) {
      openModal({ kind: 'join_code', code: sharedCode.toUpperCase() });
      url.searchParams.delete('code');
      history.replaceState(history.state, '', url.toString());
    }
  });

  onDestroy(closeLobbyWs);
</script>

<div class="screen on">
  <main class="wrap home">
    <section class="home-top">
      <div class="home-mast">
        <div>
          <h1 class="big">slomp</h1>
          <p class="lede">Hear half a second. Name the song before your friends do.</p>
        </div>
      </div>
      <div class="home-act">
        <div class="home-create">
          <h2>New room</h2>
          <p>Start a new game and invite friends with the room code.</p>
          <div>
            <button type="button" class="btn btn-lg btn-ink" onclick={startCreate}>
              <Icon name="plus" />Create room
            </button>
          </div>
        </div>
        <form class="home-join" onsubmit={startJoinByCode}>
          <h2>Join with a code</h2>
          <p class="muted">Got a code from a friend? Drop it in below.</p>
          <div class="join-row">
            <label class="sr" for="jc">Room code</label>
            <input
              id="jc"
              class="input code-in"
              maxlength="8"
              placeholder="ABC123"
              autocomplete="off"
              value={joinCode}
              oninput={onCodeInput}
            />
            <button class="btn btn-cream" type="submit" disabled={!joinCode.trim()}>Join</button>
          </div>
        </form>
      </div>
    </section>

    {#if error}
      <p class="field-err" role="alert"><Icon name="alert" size="sm" />{error}</p>
    {/if}

    <section aria-labelledby="pr">
      <div class="sect-h">
        <h2 id="pr">
          Public rooms
          {#if publicRooms !== null}
            <span class="cat muted live">
              {publicRooms.length === 0 ? 'Live · none open' : `Live · ${publicRooms.length} open`}
            </span>
          {/if}
        </h2>
        <button
          type="button"
          class="btn btn-sm btn-line"
          onclick={loadPublicRooms}
          disabled={publicLoading}
        >
          <Icon name="refresh" size="sm" />{publicLoading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {#if publicError}
        <p class="field-err pub-err" role="alert"><Icon name="alert" size="sm" />{publicError}</p>
      {/if}

      {#if publicRooms === null && !publicError}
        <div class="loading" role="status">
          <p class="muted">Loading public rooms…</p>
          <div class="indet"><i></i></div>
        </div>
      {:else if publicRooms && publicRooms.length === 0}
        <div class="empty">
          <h3>No public rooms right now</h3>
          <p>Create one and toggle “Public” in the lobby to let others find it here.</p>
          <div class="empty-act">
            <button type="button" class="btn btn-cream" onclick={startCreate}>
              <Icon name="plus" />Create room
            </button>
          </div>
        </div>
      {:else if publicRooms}
        <table class="rooms">
          <thead>
            <tr>
              <th>Room</th>
              <th>Status</th>
              <th>Mode</th>
              <th>Host</th>
              <th class="n">Players</th>
              <th class="n">Songs</th>
              <th class="n"><span class="sr">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {#each publicRooms as room (room.id)}
              {@const mode = room.game_mode === 'random' ? 'Random' : 'Classic'}
              <tr>
                <td class="c-name">
                  <div class="r-name">{room.name ?? 'Untitled room'}</div>
                  {#if room.joins_as_spectator}
                    <div class="r-note">
                      <Icon name="eye" size="sm" />Game in progress — you'll spectate until the next game
                    </div>
                  {/if}
                  {#if room.cleanup_at}
                    <div class="r-note warn">
                      <Icon name="clock" size="sm" /><span
                        >Empty — closes in <span class="num">{cleanupSeconds(room.cleanup_at)}</span> s
                        unless someone joins</span
                      >
                    </div>
                  {/if}
                </td>
                <td class="c-status">
                  <span class="ink {STAGE_BADGE[room.status].cls}">{STAGE_BADGE[room.status].label}</span>
                </td>
                <td class="c-mode">{mode}</td>
                <td class="c-host">
                  {#if room.leader_username}{room.leader_username}{:else}<span class="muted">No host</span>{/if}
                </td>
                <td class="n">{room.player_count}</td>
                <td class="n">{songsLabel(room)}</td>
                <td class="c-meta-sm">
                  {mode} · {room.player_count}
                  {room.player_count === 1 ? 'player' : 'players'} · {songsLabelLong(room)}
                </td>
                <td class="a">
                  <button
                    type="button"
                    class="btn btn-sm {room.joins_as_spectator ? 'btn-line' : 'btn-cream'}"
                    onclick={() => startJoinPublic(room.id)}
                  >
                    {#if room.joins_as_spectator}<Icon name="eye" size="sm" />Spectate{:else}Join{/if}
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
  </main>
</div>

{#if modal !== null}
  <div
    class="scrim"
    role="dialog"
    aria-modal="true"
    aria-labelledby="nd-t"
    tabindex="-1"
    onkeydown={onModalKeydown}
  >
    <form class="dialog" data-phase="lobby" onsubmit={submitModal}>
      <div class="dialog-h"><h2 id="nd-t">Pick a name</h2></div>
      <div class="dialog-b">
        <p class="nd-lede">This is how other players will see you in the room.</p>
        <label class="label" for="nm">Your name</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          id="nm"
          class="input"
          class:err={modalError !== null}
          bind:value={modalUsername}
          placeholder="your name"
          minlength="3"
          maxlength="32"
          autocomplete="off"
          aria-invalid={modalError !== null ? 'true' : undefined}
          aria-describedby={modalError !== null ? 'nm-e' : 'nm-h'}
          autofocus
        />
        {#if modalError}
          <p class="field-err" id="nm-e"><Icon name="alert" size="sm" />{modalError}</p>
        {:else}
          <p class="hint" id="nm-h">3–32 characters. You can rename yourself in the lobby.</p>
        {/if}
      </div>
      <div class="dialog-f">
        <button type="button" class="btn btn-line" onclick={closeModal} disabled={modalSubmitting}>
          Cancel
        </button>
        <button
          type="submit"
          class="btn btn-phase"
          disabled={modalSubmitting || !modalUsername.trim()}
        >
          {modalSubmitting ? 'Joining…' : 'Continue'}
        </button>
      </div>
    </form>
  </div>
{/if}

<style>
  .live {
    margin-left: 12px;
  }
  .pub-err {
    margin: 0 0 calc(2 * var(--m));
  }
  .loading {
    padding: calc(2 * var(--m)) 0;
  }
  .empty-act {
    margin-top: calc(3 * var(--m));
  }
  .nd-lede {
    margin-bottom: calc(2 * var(--m));
  }
</style>
