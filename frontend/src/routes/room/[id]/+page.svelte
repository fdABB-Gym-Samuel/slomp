<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { api, APIError } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { room } from '$lib/ws.svelte';
  import RoomHeader from '$lib/components/RoomHeader.svelte';
  import LobbyPhase from '$lib/components/LobbyPhase.svelte';
  import SelectingPhase from '$lib/components/SelectingPhase.svelte';
  import PlayingPhase from '$lib/components/PlayingPhase.svelte';
  import ResultsPhase from '$lib/components/ResultsPhase.svelte';
  import Icon from '$lib/components/Icon.svelte';

  let connectError = $state<string | null>(null);
  // Name/code of the room being joined (from the REST lookup) so the
  // connecting and kicked screens can name it. The ws store clears
  // `room.room` on kick, so remember the last values we saw.
  let roomName = $state<string | null>(null);
  let roomCode = $state<string | null>(null);
  $effect(() => {
    if (room.room) {
      roomName = room.room.name;
      roomCode = room.room.code;
    }
  });

  onMount(async () => {
    if (!auth.user) {
      // Joining requires picking a name on the home page first. Forward
      // any share-link code so the home page can prefill the join modal.
      const code = $page.url.searchParams.get('code');
      goto(code ? `/?code=${encodeURIComponent(code)}` : '/');
      return;
    }
    const id = $page.params.id;
    if (!id) {
      connectError = 'missing room id';
      return;
    }
    try {
      const existing = await api.getRoom(id);
      roomName = existing.name;
      roomCode = existing.code;
      const isMember = existing.players.some((p) => p.user.id === auth.user!.id);
      if (!isMember) {
        // The user has a session but isn't in this room. Send them home to
        // pick a name (they'd need a fresh identity per the per-room model).
        goto('/');
        return;
      }
      // Strip any leftover ?code= from the URL so it doesn't linger.
      if ($page.url.searchParams.has('code')) {
        const cleanUrl = `${$page.url.pathname}${$page.url.hash}`;
        history.replaceState(history.state, '', cleanUrl);
      }
      room.connect(id);
    } catch (e) {
      connectError = e instanceof APIError ? e.message : String(e);
    }
  });

  onDestroy(() => {
    room.disconnect();
  });
</script>

{#snippet plainBand(code: string | null)}
  <header class="band plain">
    <div class="wrap band-in" style="grid-template-columns:auto 1fr auto">
      <a class="wordmark" href="/">slomp</a><span></span>
      {#if code}<span class="cat muted">SLOMP-{code}</span>{/if}
    </div>
  </header>
{/snippet}

<!-- Phase components render their own <main class="wrap"> (the lobby's is a
     tabpanel followed by the sticky save bar), so this only stacks the band
     above them. -->
<div class="screen on">
  {#if room.kickedSelf}
    {@render plainBand(null)}
    <div class="center">
      <div class="status-plate">
        <h2>You were removed from the room</h2>
        <p>
          The room leader kicked you{roomName ? ` from ${roomName}` : ''}. You can
          join another room from the home page.
        </p>
        <button type="button" class="btn btn-lg btn-cream" onclick={() => goto('/')}>
          <Icon name="back" size="sm" />Back to home
        </button>
      </div>
    </div>
  {:else if connectError}
    {@render plainBand(roomCode)}
    <div class="center">
      <div class="status-plate" role="alert">
        <h2>Couldn't connect to room</h2>
        <p class="field-err"><Icon name="alert" size="sm" />{connectError}</p>
        <button type="button" class="btn btn-lg btn-cream" onclick={() => goto('/')}>
          <Icon name="back" size="sm" />Back to home
        </button>
      </div>
    </div>
  {:else if !room.room}
    {@render plainBand(roomCode)}
    <div class="center">
      <div class="status-plate" role="status">
        <h2>Connecting to room…</h2>
        <p>
          {#if roomName}Joining <b class="rn">{roomName}</b>.{' '}{/if}This usually takes a
          second.
        </p>
        <div class="indet"><i></i></div>
      </div>
    </div>
  {:else}
    <RoomHeader roomData={room.room} />

    {#if room.room.status === 'lobby'}
      <LobbyPhase roomData={room.room} />
    {:else if room.room.status === 'selecting'}
      <SelectingPhase roomData={room.room} />
    {:else if room.room.status === 'playing'}
      <PlayingPhase roomData={room.room} />
    {:else if room.room.status === 'results'}
      <ResultsPhase roomData={room.room} />
    {/if}
  {/if}
</div>

<style>
  .rn {
    color: var(--cream);
  }
  .status-plate .field-err {
    font-size: 1.125rem;
    margin-top: 0;
    margin-bottom: calc(4 * var(--m));
    color: var(--cherry-t);
  }
</style>
