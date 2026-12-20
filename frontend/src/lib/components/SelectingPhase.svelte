<script lang="ts">
  import { api, APIError } from '$lib/api';
  import { searchSongs } from '$lib/deezer';
  import { auth } from '$lib/auth.svelte';
  import { confirmDialog } from '$lib/confirm.svelte';
  import type { Room, SongCandidate, SubmittedSong } from '$lib/types';
  import PlayerList from './PlayerList.svelte';
  import Icon from './Icon.svelte';

  let { roomData }: { roomData: Room } = $props();

  let query = $state('');
  let results = $state<SongCandidate[]>([]);
  let searching = $state(false);
  let mySongs = $state<SubmittedSong[]>([]);
  let submitting = $state<string | null>(null);
  let error = $state<string | null>(null);
  let starting = $state(false);
  let backing = $state(false);
  let playerError = $state<string | null>(null);
  let highlightedIndex = $state(0);
  let resultListEl: HTMLUListElement | null = $state(null);

  // Inline preview player for the picking phase. Plays Deezer's preview MP3
  // straight from cdnt-preview.dzcdn.net so no audio bytes go through our
  // backend. One shared <audio> element; `previewPlayingId` is the Deezer
  // track id of whatever's currently audible.
  let audio: HTMLAudioElement | null = $state(null);
  let previewPlayingId = $state<string | null>(null);
  // 0..1 progress of the audible preview, drawn as the row's progress bar.
  let previewProgress = $state(0);

  function togglePreview(trackId: string, previewUrl: string | null) {
    if (!previewUrl || !audio) return;
    if (previewPlayingId === trackId) {
      audio.pause();
      return;
    }
    audio.src = previewUrl;
    previewPlayingId = trackId;
    previewProgress = 0;
    audio.play().catch(() => {
      previewPlayingId = null;
    });
  }

  function onPreviewPause() {
    previewPlayingId = null;
  }

  function onPreviewTime() {
    if (!audio || !audio.duration) return;
    previewProgress = Math.min(1, audio.currentTime / audio.duration);
  }

  const isLeader = $derived(auth.user?.id === roomData.leader_id);
  const quota = $derived(roomData.settings.songs_per_player);
  const isSpectator = $derived(
    roomData.players.find((p) => p.user.id === auth.user?.id)?.spectating ?? false
  );
  const allReady = $derived(
    roomData.players.every((p) => p.spectating || p.songs_submitted >= quota)
  );
  const enoughActive = $derived(
    roomData.players.filter((p) => !p.spectating).length >= 2
  );
  const activeCount = $derived(roomData.players.filter((p) => !p.spectating).length);
  const readyCount = $derived(
    roomData.players.filter((p) => !p.spectating && p.songs_submitted >= quota).length
  );
  const leaderName = $derived(
    roomData.players.find((p) => p.user.id === roomData.leader_id)?.user.username ?? 'The leader'
  );
  const remaining = $derived(Math.max(0, quota - mySongs.length));

  let searchTimer: ReturnType<typeof setTimeout> | null = null;

  function onQueryInput() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 300);
  }

  $effect(() => {
    results;
    highlightedIndex = 0;
  });

  $effect(() => {
    if (!resultListEl) return;
    const el = resultListEl.children[highlightedIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  });

  function onSearchKeyDown(e: KeyboardEvent) {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlightedIndex = (highlightedIndex + 1) % results.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlightedIndex = (highlightedIndex - 1 + results.length) % results.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (submitting !== null) return;
      const r = results[highlightedIndex];
      if (!r) return;
      if (mySongs.some((m) => m.track_id === r.track_id)) return;
      submit(r);
    }
  }

  async function runSearch() {
    const q = query.trim();
    if (q.length < 1) {
      results = [];
      return;
    }
    searching = true;
    error = null;
    try {
      results = await searchSongs(q, roomData.settings);
    } catch (e) {
      error = e instanceof APIError ? e.message : (e as Error).message;
    } finally {
      searching = false;
    }
  }

  async function loadMine() {
    try {
      mySongs = await api.mySongs(roomData.id);
    } catch (e) {
      console.error('failed to load my songs', e);
    }
  }

  $effect(() => {
    if (!isSpectator) loadMine();
  });

  async function submit(track: SongCandidate) {
    submitting = track.track_id;
    error = null;
    if (audio && previewPlayingId === track.track_id) audio.pause();
    try {
      await api.submitSong(roomData.id, track.track_id);
      await loadMine();
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    } finally {
      submitting = null;
    }
  }

  async function remove(songId: string) {
    const target = mySongs.find((m) => m.id === songId);
    if (audio && target && previewPlayingId === target.track_id) {
      audio.pause();
    }
    try {
      await api.deleteSong(roomData.id, songId);
      await loadMine();
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    }
  }

  async function startGame() {
    starting = true;
    error = null;
    try {
      await api.changePhase(roomData.id, 'playing');
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    } finally {
      starting = false;
    }
  }

  async function backToLobby() {
    const ok = await confirmDialog({
      title: 'Back to lobby?',
      body: "Everyone's picks will be discarded.",
      confirmLabel: 'Back to lobby',
      danger: true,
    });
    if (!ok) return;
    backing = true;
    error = null;
    try {
      await api.changePhase(roomData.id, 'lobby');
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    } finally {
      backing = false;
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
</script>

<main class="wrap">
  <div class="pick-grid">
    {#if isSpectator}
      <section aria-labelledby="sp-h">
        <div class="sect-h"><h2 id="sp-h">You joined mid-game</h2></div>
        <p class="spec-copy">
          The current game is in song selection. You'll join in for the next
          game once this one wraps up.
        </p>
      </section>
    {:else}
      <section aria-labelledby="fs">
        <div class="sect-h">
          <h2 id="fs">Find songs</h2>
          <span class="side num">{mySongs.length} / {quota} picked</span>
        </div>
        <div class="input-icon">
          <Icon name="search" />
          <label class="sr" for="ps">Search artist or title</label>
          <input
            id="ps"
            class="input search"
            placeholder={mySongs.length >= quota
              ? 'All your picks are in'
              : 'Search artist or title…'}
            autocomplete="off"
            bind:value={query}
            oninput={onQueryInput}
            onkeydown={onSearchKeyDown}
            disabled={mySongs.length >= quota}
          />
        </div>
        {#if searching}
          <p class="hint" role="status">Searching…</p>
        {/if}
        {#if error}
          <p class="field-err" role="alert"><Icon name="alert" size="sm" />{error}</p>
        {/if}
        {#if results.length > 0 && mySongs.length < quota}
          <ul bind:this={resultListEl} class="sresults" data-phase="picking">
            {#each results as r, i (r.track_id)}
              {@const isPlaying = previewPlayingId === r.track_id}
              {@const picked = mySongs.some((m) => m.track_id === r.track_id)}
              <li class:playing={isPlaying} class:hl={highlightedIndex === i}>
                <div class="cv">
                  <span class="plate">
                    {#if r.album_image_url}
                      <img src={r.album_image_url} alt="" width="64" height="64" />
                    {/if}
                  </span>
                  {#if r.preview_url}
                    <button
                      type="button"
                      class="pv"
                      aria-pressed={isPlaying}
                      aria-label="{isPlaying ? 'Pause preview' : 'Play preview'} of {r.title}"
                      onclick={() => togglePreview(r.track_id, r.preview_url)}
                    >
                      <Icon name={isPlaying ? 'pause' : 'play'} filled />
                    </button>
                  {/if}
                </div>
                <div class="txt">
                  <div class="ttl">{r.title}</div>
                  <div class="sub">
                    {r.artist}{#if r.album}<span class="alb">{' · '}{r.album}</span>{/if}
                  </div>
                  {#if isPlaying}
                    <div class="pvbar" aria-hidden="true">
                      <i style="width:{(previewProgress * 100).toFixed(1)}%"></i>
                    </div>
                  {/if}
                </div>
                <div class="popc"><b>{r.popularity ?? '?'}</b><span>POP.</span></div>
                {#if picked}
                  <button type="button" class="btn btn-sm" disabled>
                    <Icon name="check" size="sm" />Picked
                  </button>
                {:else}
                  <button
                    type="button"
                    class="btn btn-sm btn-phase"
                    disabled={submitting !== null}
                    onclick={() => submit(r)}
                  >
                    {#if submitting === r.track_id}
                      Adding…
                    {:else}
                      <Icon name="plus" size="sm" />Pick
                    {/if}
                  </button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
        <p class="hint previews">
          Previews are 30 s clips from Deezer.{#if roomData.settings.min_popularity > 0}
            Popularity is Deezer's 0–100 score; this room needs {roomData.settings
              .min_popularity} or more.{/if}
        </p>
      </section>
    {/if}

    <aside class="pick-side" data-phase="picking">
      {#if !isSpectator}
        <section aria-labelledby="yp">
          <div class="sect-h">
            <h2 id="yp">Your picks</h2>
            <span class="side num picks-count">{mySongs.length} / {quota}</span>
          </div>
          <ul class="mypicks">
            {#each mySongs as s (s.id)}
              {@const isPlaying = previewPlayingId === s.track_id}
              <li>
                <div class="cv">
                  <span class="plate">
                    {#if s.album_image_url}
                      <img src={s.album_image_url} alt="" width="48" height="48" />
                    {/if}
                  </span>
                  {#if s.preview_url}
                    <button
                      type="button"
                      class="pv"
                      aria-pressed={isPlaying}
                      aria-label="{isPlaying ? 'Pause preview' : 'Play preview'} of {s.title}"
                      onclick={() => togglePreview(s.track_id, s.preview_url)}
                    >
                      <Icon name={isPlaying ? 'pause' : 'play'} filled size="sm" />
                    </button>
                  {/if}
                </div>
                <div class="txt">
                  <div class="ttl pick-ttl">{s.title}</div>
                  <div class="sub">{s.artist}</div>
                </div>
                <button type="button" class="btn btn-sm btn-text" onclick={() => remove(s.id)}>
                  Remove<span class="sr"> {s.title}</span>
                </button>
              </li>
            {/each}
            {#if remaining > 0}
              <li class="slot">
                {remaining === 1
                  ? 'One more to go'
                  : mySongs.length === 0
                    ? `Pick ${quota} songs`
                    : `${remaining} more to go`}
              </li>
            {/if}
          </ul>
        </section>
      {/if}

      <section aria-labelledby="pp">
        <div class="sect-h">
          <h2 id="pp">Players</h2>
          <span class="side num">{readyCount} of {activeCount} ready</span>
        </div>
        <PlayerList
          players={roomData.players}
          leaderId={roomData.leader_id}
          songsPerPlayer={quota}
          showSubmissions
          highlightUserId={auth.user?.id ?? null}
          roomId={roomData.id}
          showLeaderActions={isLeader}
          onKick={kick}
        />
        {#if playerError}
          <p class="field-err" role="alert"><Icon name="alert" size="sm" />{playerError}</p>
        {/if}
      </section>

      {#if isLeader}
        <div class="leadbar">
          <button
            type="button"
            class="btn btn-lg btn-phase"
            disabled={starting || backing || !allReady || !enoughActive}
            onclick={startGame}
            title={!enoughActive
              ? "need at least 2 active players (spectators don't count)"
              : !allReady
                ? 'waiting for everyone to finish picking'
                : ''}
          >
            {starting
              ? 'Starting…'
              : !enoughActive
                ? 'Need at least 2 players'
                : !allReady
                  ? 'Waiting for picks'
                  : 'Start the game'}
          </button>
          <button
            type="button"
            class="btn btn-line"
            disabled={starting || backing}
            onclick={backToLobby}
          >
            <Icon name="back" size="sm" />{backing ? 'Returning…' : 'Back to lobby'}
          </button>
        </div>
      {:else}
        <p class="muted">{leaderName} starts the game once everyone has picked.</p>
      {/if}
    </aside>
  </div>
  <audio
    bind:this={audio}
    onpause={onPreviewPause}
    onended={onPreviewPause}
    ontimeupdate={onPreviewTime}
  ></audio>
</main>

<style>
  .search {
    height: 56px;
    font-size: 1.125rem;
  }
  .txt {
    min-width: 0;
  }
  .previews {
    margin-top: 16px;
  }
  .spec-copy {
    font-size: 1.125rem;
    max-width: 40ch;
  }
  .pick-side {
    display: flex;
    flex-direction: column;
    gap: 40px;
  }
  .picks-count {
    color: var(--cream);
    font-weight: 700;
    font-size: 1.25rem;
  }
  .pick-ttl {
    font-size: 1rem;
  }
  /* Keyboard-highlighted result: every row carries the same padding, so
     the highlight is only a fill and an inset outline and nothing shifts. */
  .sresults li.hl:not(.playing) {
    background: var(--ink-2);
    box-shadow: inset 0 0 0 2px var(--rule-2);
  }
  .sresults li.hl.playing {
    box-shadow: inset 0 0 0 2px var(--tangerine-t);
  }
  .pvbar i {
    transition: width 250ms linear;
  }
</style>
