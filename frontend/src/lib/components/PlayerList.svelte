<script lang="ts">
  import { api, APIError } from '$lib/api';
  import type { RoomPlayer } from '$lib/types';
  import Icon from './Icon.svelte';

  let {
    players,
    leaderId,
    songsPerPlayer,
    showSubmissions = false,
    highlightUserId = null,
    roomId = null,
    showLeaderActions = false,
    onPromote,
    onKick,
  }: {
    players: RoomPlayer[];
    leaderId: string | null;
    songsPerPlayer?: number;
    showSubmissions?: boolean;
    highlightUserId?: string | null;
    roomId?: string | null;
    showLeaderActions?: boolean;
    onPromote?: (userId: string, username: string) => void;
    onKick?: (userId: string, username: string) => void;
  } = $props();

  // Tick once a second so the displayed countdown stays current. Only runs
  // while a deadline exists, to avoid invalidating the component every
  // second when nobody is disconnected.
  let now = $state(Date.now() / 1000);
  $effect(() => {
    const needsTicker = players.some((p) => p.auto_leave_at != null);
    if (!needsTicker) return;
    const id = setInterval(() => (now = Date.now() / 1000), 500);
    return () => clearInterval(id);
  });

  function secondsUntil(deadline: number): number {
    return Math.max(0, Math.ceil(deadline - now));
  }

  let editing = $state(false);
  let draftName = $state('');
  let renameError = $state<string | null>(null);
  let renameSubmitting = $state(false);

  function startEdit(currentName: string) {
    draftName = currentName;
    renameError = null;
    editing = true;
  }

  function cancelEdit() {
    editing = false;
    renameError = null;
  }

  async function submitRename(e: Event) {
    e.preventDefault();
    if (!roomId) return;
    const name = draftName.trim();
    if (name.length < 3 || name.length > 32) {
      renameError = '3–32 characters';
      return;
    }
    renameSubmitting = true;
    renameError = null;
    try {
      await api.renameInRoom(roomId, name);
      editing = false;
    } catch (err) {
      renameError = err instanceof APIError ? err.message : String(err);
    } finally {
      renameSubmitting = false;
    }
  }
</script>

<ul class="plist">
  {#each players as p (p.user.id)}
    {@const mine = p.user.id === highlightUserId}
    <li class:me={mine}>
      <span
        class="conn"
        class:off={!p.connected}
        title={p.connected ? 'connected' : 'disconnected'}
      ></span>
      <span class="sr">{p.connected ? 'connected' : 'disconnected'}</span>
      <div class="pname">
        {#if mine && editing && roomId}
          <form onsubmit={submitRename} class="rename">
            <label class="sr" for="rename-input">New name</label>
            <!-- svelte-ignore a11y_autofocus -->
            <input
              id="rename-input"
              class="input"
              class:err={renameError}
              bind:value={draftName}
              minlength="3"
              maxlength="32"
              autocomplete="off"
              autofocus
              aria-invalid={renameError ? true : undefined}
              aria-describedby={renameError ? 'rename-err' : undefined}
              onkeydown={(e) => {
                if (e.key === 'Escape') cancelEdit();
              }}
            />
            <button
              type="submit"
              class="btn btn-sm btn-cream"
              disabled={renameSubmitting || !draftName.trim()}
            >
              {renameSubmitting ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-text"
              onclick={cancelEdit}
              disabled={renameSubmitting}
            >
              Cancel
            </button>
            {#if renameError}
              <p id="rename-err" class="field-err rename-err" role="alert">
                <Icon name="alert" size="sm" />{renameError}
              </p>
            {/if}
          </form>
        {:else}
          <span class="n">{p.user.username}</span>
          {#if mine}
            <span class="tag you">you</span>
          {/if}
          {#if p.user.id === leaderId}
            <span class="tag lead">leader</span>
          {/if}
          {#if p.spectating}
            <span class="tag" title="Joined mid-game; sits out until the next game">
              <Icon name="eye" size="sm" />spectating
            </span>
          {/if}
          {#if !p.connected && p.auto_leave_at}
            <span class="away" title="Auto-leaves the room when this hits 0">
              <Icon name="wifi" size="sm" />auto-leave in
              <span class="num">{secondsUntil(p.auto_leave_at)}</span> s
            </span>
          {/if}
          {#if mine && roomId}
            <button
              type="button"
              class="btn btn-text"
              title="Change name"
              onclick={() => startEdit(p.user.username)}
            >
              <Icon name="pencil" size="sm" />Rename
            </button>
          {/if}
        {/if}
      </div>
      <div class="pact">
        {#if showLeaderActions && p.user.id !== leaderId}
          {#if onPromote}
            <button
              type="button"
              class="btn btn-sm btn-line"
              title="Make leader"
              aria-label="Promote {p.user.username}"
              onclick={() => onPromote?.(p.user.id, p.user.username)}
            >
              <Icon name="crown" size="sm" /><span class="lbl-sm-hide">Promote</span>
            </button>
          {/if}
          {#if onKick}
            <button
              type="button"
              class="btn btn-sm btn-line"
              title="Kick from room"
              aria-label="Kick {p.user.username}"
              onclick={() => onKick?.(p.user.id, p.user.username)}
            >
              <Icon name="kick" size="sm" /><span class="lbl-sm-hide">Kick</span>
            </button>
          {/if}
        {/if}
        {#if showSubmissions && songsPerPlayer}
          {#if p.spectating}
            <span class="muted spec">spectating</span>
          {:else}
            {@const done = p.songs_submitted >= songsPerPlayer}
            <span class="prog" class:done>
              {#if done}<Icon name="check" size="sm" />{/if}{p.songs_submitted} / {songsPerPlayer}
              {#if done}<span class="sr">(done)</span>{/if}
            </span>
          {/if}
        {/if}
      </div>
    </li>
  {/each}
</ul>

<style>
  .rename-err {
    flex-basis: 100%;
    margin-top: 0;
  }
  .spec {
    font-size: 0.875rem;
  }
</style>
