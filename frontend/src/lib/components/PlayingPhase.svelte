<script lang="ts">
  import { api, APIError } from '$lib/api';
  import { searchSongs } from '$lib/deezer';
  import { auth } from '$lib/auth.svelte';
  import { room } from '$lib/ws.svelte';
  import { volume } from '$lib/volume.svelte';
  import type { Room, SongCandidate } from '$lib/types';
  import RoundIntermission from './RoundIntermission.svelte';
  import VolumeControl from './VolumeControl.svelte';
  import Record, { type DeckState, type RecordMarker } from './Record.svelte';
  import Icon from './Icon.svelte';

  let { roomData }: { roomData: Room } = $props();

  let query = $state('');
  let searchResults = $state<SongCandidate[]>([]);
  let searching = $state(false);
  let searchTimer: ReturnType<typeof setTimeout> | null = null;
  let highlightedIndex = $state(0);
  let resultListEl: HTMLUListElement | null = $state(null);

  let lastResult = $state<{ correct: boolean; points: number } | null>(null);
  // The player's own guess/skip history for the active round lives on the
  // shared room store so a mid-round reconnect can re-hydrate it from the
  // server-replayed `my_attempts` event.
  const myAttempts = $derived(room.myAttempts);
  let submitting = $state(false);
  let error = $state<string | null>(null);
  let showMatchingHelp = $state(false);

  let audio: HTMLAudioElement | null = $state(null);
  let playing = $state(false);
  let playbackSec = $state(0);
  let srcBracket: number | null = null;
  let rafId: number | null = null;
  let now = $state(Date.now());

  const meId = $derived(auth.user?.id ?? '');
  const active = $derived(room.activeRound);
  const isPicker = $derived(!!active && active.picker_ids.includes(meId));
  const isSpectator = $derived(
    roomData.players.find((p) => p.user.id === meId)?.spectating ?? false
  );
  const myBracket = $derived(room.bracketIndices[meId] ?? 0);
  const myFinished = $derived(room.finishedPlayers[meId] ?? null);
  const brackets = $derived(active?.guess_brackets_seconds ?? []);
  const currentBracketSec = $derived(
    brackets[Math.min(myBracket, brackets.length - 1)] ?? 0
  );
  const nextBracketSec = $derived(brackets[myBracket + 1] ?? null);
  const roundDeadline = $derived(
    active
      ? new Date(active.started_at_server).getTime() +
          active.round_max_seconds * 1000
      : null
  );
  const secondsLeft = $derived(
    roundDeadline !== null
      ? Math.max(0, Math.ceil((roundDeadline - now) / 1000))
      : null
  );
  const pickerNames = $derived(
    active
      ? active.picker_ids.map(
          (id) =>
            roomData.players.find((p) => p.user.id === id)?.user.username ??
            'someone'
        )
      : []
  );
  const pickerLabel = $derived(formatList(pickerNames));

  // Remember who picked the round that just ended: round_ended clears
  // activeRound, but the intermission credits the picker. (Lost on a
  // reconnect mid-intermission, in which case the credit is just omitted.)
  let lastPickerIds = $state<string[]>([]);
  let lastPickerLabel = $state<string | null>(null);
  $effect(() => {
    if (!active) return;
    lastPickerIds = active.picker_ids;
    lastPickerLabel = active.picker_ids.length > 0 ? pickerLabel : null;
  });

  function formatList(items: string[]): string {
    if (items.length === 0) return 'someone';
    if (items.length === 1) return items[0];
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }

  function usernameOf(id: string): string {
    return (
      roomData.players.find((p) => p.user.id === id)?.user.username ??
      id.slice(0, 6)
    );
  }

  function attemptKind(a: {
    kind: string;
    correct: boolean | null;
    hint_fulfilled: boolean;
  }): 'skip' | 'correct' | 'hint' | 'wrong' {
    if (a.kind === 'skip') return 'skip';
    if (a.correct) return 'correct';
    if (a.hint_fulfilled) return 'hint';
    return 'wrong';
  }

  // Everyone who guesses this round: not a picker, not spectating.
  const guessers = $derived(
    active
      ? roomData.players.filter(
          (p) => !p.spectating && !active.picker_ids.includes(p.user.id)
        )
      : []
  );
  const gotItCount = $derived(
    guessers.filter((p) => room.finishedPlayers[p.user.id]?.outcome === 'correct').length
  );
  const stillGuessing = $derived(
    guessers.filter((p) => p.user.id !== meId && !room.finishedPlayers[p.user.id])
  );
  // Picker view: each guesser's marker sits on the track of their bracket.
  const markers: RecordMarker[] = $derived(
    guessers.map((p) => {
      const fin = room.finishedPlayers[p.user.id];
      return {
        name: p.user.username,
        bracket: room.bracketIndices[p.user.id] ?? 0,
        state: !fin ? 'guessing' : fin.outcome === 'correct' ? 'correct' : 'out',
      };
    })
  );
  const markersLabel = $derived(
    markers
      .map((m) =>
        m.state === 'correct'
          ? `${m.name} got it at ${brackets[m.bracket] ?? '?'} s`
          : m.state === 'out'
            ? `${m.name} is out of brackets`
            : `${m.name} at ${brackets[m.bracket] ?? '?'} s`
      )
      .join(', ')
  );
  const standings = $derived(
    [...roomData.players]
      .filter((p) => !p.spectating)
      .sort((a, b) => b.score - a.score || a.user.username.localeCompare(b.user.username))
  );

  // Needle state for the record: idle (arm at rest), playing, or paused.
  let deck = $state<DeckState>('idle');
  const clipProgress = $derived(
    currentBracketSec > 0 ? Math.min(1, playbackSec / currentBracketSec) : 0
  );

  $effect(() => {
    // Keep the <audio> element in sync with the shared volume. Volume is a
    // property on the element, so it survives the per-bracket src swaps —
    // re-applying here just covers the element (re)mounting or the slider
    // moving.
    if (audio) audio.volume = volume.level;
  });

  $effect(() => {
    // When the active round changes, reset local state. (myAttempts lives
    // on the room store and is reset there by the round_started handler.)
    active;
    query = '';
    searchResults = [];
    lastResult = null;
    playbackSec = 0;
    srcBracket = null;
    if (audio) {
      // Clear the src so any in-flight load for the previous round's URL
      // is aborted. Otherwise the browser can keep fetching the old
      // /rounds/<old>/audio after the round transitions and the server
      // 404s it — surfacing as a NotSupportedError on the <audio> element.
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    playing = false;
    deck = 'idle';
  });

  $effect(() => {
    // When the player's bracket changes, the previously-fetched audio slice
    // is stale — discard it so the next play() refetches a longer slice.
    myBracket;
    if (audio && !audio.paused) audio.pause();
    playbackSec = 0;
    srcBracket = null;
    deck = 'idle';
  });

  $effect(() => {
    if (!active) return;
    const id = setInterval(() => {
      now = Date.now();
    }, 250);
    return () => clearInterval(id);
  });

  function tickPlayback() {
    if (audio) playbackSec = audio.currentTime;
    rafId = requestAnimationFrame(tickPlayback);
  }

  function startTracking() {
    if (rafId == null) rafId = requestAnimationFrame(tickPlayback);
  }

  function stopTracking() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  async function togglePlayback() {
    if (!audio || !active) return;
    if (playing) {
      audio.pause();
      return;
    }
    // Cache-bust so the server slices fresh bytes for the current bracket.
    // Only refetch when the bracket changed since the last load, so a pause
    // can be resumed without restarting. After a natural end, just rewind.
    if (srcBracket !== myBracket) {
      audio.src = `${active.audio_url}?t=${Date.now()}`;
      srcBracket = myBracket;
      playbackSec = 0;
    } else if (audio.ended) {
      audio.currentTime = 0;
      playbackSec = 0;
    }
    try {
      await audio.play();
    } catch (e) {
      // NotSupportedError fires when the audio response wasn't decodable —
      // typically because the round transitioned between us setting src
      // and the server slicing the bytes (the server returns a 404 JSON
      // body, the <audio> element rejects it). Recover silently so the
      // user can hit play again on the now-current round.
      if (e instanceof DOMException && e.name === 'NotSupportedError') {
        srcBracket = null;
        return;
      }
      error = String(e);
    }
  }

  function onAudioPlay() {
    playing = true;
    deck = 'playing';
    startTracking();
  }

  function onAudioPause() {
    playing = false;
    stopTracking();
    if (srcBracket === null) {
      // The slice was discarded (bracket or round changed) before this
      // async pause event landed: the needle goes back to rest.
      playbackSec = 0;
      deck = 'idle';
      return;
    }
    if (audio) playbackSec = audio.currentTime;
    // A natural end fires `pause` (with `ended` already true) before `ended`.
    deck = audio?.ended ? 'idle' : 'paused';
  }

  function onAudioEnded() {
    playing = false;
    deck = 'idle';
    stopTracking();
    if (audio) playbackSec = audio.currentTime;
  }

  function onAudioError() {
    // The <audio> element fires `error` independently of the play()
    // promise — e.g., when a preload finishes after the round ended and
    // the server 404s. Reset playback bookkeeping so the next togglePlayback
    // refetches the current round's audio cleanly.
    playing = false;
    deck = 'idle';
    stopTracking();
    srcBracket = null;
    playbackSec = 0;
  }

  function onQueryInput() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 300);
  }

  $effect(() => {
    searchResults;
    highlightedIndex = 0;
  });

  $effect(() => {
    if (!resultListEl) return;
    const el = resultListEl.children[highlightedIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  });

  function onSearchKeyDown(e: KeyboardEvent) {
    if (searchResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlightedIndex = (highlightedIndex + 1) % searchResults.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlightedIndex =
        (highlightedIndex - 1 + searchResults.length) % searchResults.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (submitting) return;
      const r = searchResults[highlightedIndex];
      if (r) pickGuess(r);
    }
  }

  async function runSearch() {
    const q = query.trim();
    if (!q) {
      searchResults = [];
      return;
    }
    searching = true;
    error = null;
    try {
      // Apply the room's rules (popularity, required artists) so we don't
      // suggest tracks the picker couldn't have submitted.
      searchResults = await searchSongs(q, roomData.settings);
    } catch (e) {
      error = e instanceof APIError ? e.message : (e as Error).message;
    } finally {
      searching = false;
    }
  }

  async function pickGuess(track: SongCandidate) {
    if (!active) return;
    submitting = true;
    error = null;
    const priorBracket = myBracket;
    // Capture the round we're guessing against — if the round transitions
    // (round_started clears myAttempts) before the response lands, dropping
    // this update prevents the stale guess from leaking into the next round.
    const guessRoundId = active.round_id;
    try {
      const r = await api.guess(
        roomData.id,
        active.round_id,
        track.track_id
      );
      if (room.activeRound?.round_id !== guessRoundId) return;
      lastResult = { correct: r.correct, points: r.points };
      room.myAttempts = [
        ...room.myAttempts,
        {
          kind: 'guess',
          bracket_index: priorBracket,
          guess_text: `${track.title} — ${track.artist}`,
          correct: r.correct,
          hint_fulfilled: r.hint_fulfilled,
        },
      ];
      query = '';
      searchResults = [];
    } catch (err) {
      error = err instanceof APIError ? err.message : String(err);
    } finally {
      submitting = false;
    }
  }

  async function skip() {
    if (!active) return;
    submitting = true;
    error = null;
    const priorBracket = myBracket;
    const guessRoundId = active.round_id;
    try {
      await api.skip(roomData.id, active.round_id);
      if (room.activeRound?.round_id !== guessRoundId) return;
      lastResult = null;
      room.myAttempts = [
        ...room.myAttempts,
        {
          kind: 'skip',
          bracket_index: priorBracket,
          guess_text: null,
          correct: null,
          hint_fulfilled: false,
        },
      ];
    } catch (err) {
      error = err instanceof APIError ? err.message : String(err);
    } finally {
      submitting = false;
    }
  }

  // Round-ended interstitial
  const interstitial = $derived(room.lastRoundResult);
</script>

{#if interstitial && !active}
  <RoundIntermission
    result={interstitial}
    {meId}
    pickerIds={lastPickerIds}
    pickedBy={lastPickerLabel}
  />
{:else if active}
  <main class="wrap">
    <div class="round">
      {#if isSpectator}
        <div class="disc-a">
          <Record
            brackets={brackets}
            mode="spectate"
            centre="Spectating"
            centre2="NEXT GAME"
            label="Game in progress"
          />
        </div>
        <div class="deck">
          <span class="muted">Clips and covers are hidden while you spectate.</span>
        </div>
        <div class="side">
          {#if secondsLeft !== null}
            <div class="meta-row">
              <div>
                <span class="k">Round ends in</span>
                <span class="v timer num" class:urgent={secondsLeft <= 10}
                  >{secondsLeft}<small>s</small></span
                >
              </div>
            </div>
          {/if}
          <div>
            <h2 class="spec-h">Game in progress</h2>
            <p class="spec-p">
              You joined mid-game. You'll join in for the next game once this
              one wraps up.
            </p>
          </div>
          {#if standings.length > 0}
            <section aria-labelledby="sst">
              <div class="sect-h flush"><h2 id="sst" class="sm-h">Standings</h2></div>
              <table class="board spec-board">
                <tbody>
                  {#each standings as p, i (p.user.id)}
                    <tr>
                      <td class="num spec-rk">{i + 1}</td>
                      <td class="spec-nm">{p.user.username}</td>
                      <td class="r num spec-pt">{p.score.toLocaleString('en-US')}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </section>
          {/if}
        </div>
      {:else if isPicker}
        <div class="disc-a">
          <Record
            brackets={brackets}
            mode="picker"
            cover={active.album_image_url}
            {markers}
            centre="Your song"
            centre2="IS UP"
            label={markersLabel
              ? `Where each guesser is: ${markersLabel}.`
              : 'Your song is up'}
          />
        </div>
        <div class="deck">
          <div class="legend">
            <span><i style="background:var(--cream)"></i>guessing</span>
            <span><i style="background:var(--tangerine)"></i>got it</span>
            <span><i style="background:var(--rule-2)"></i>out</span>
          </div>
          <span class="muted deck-note">Each track on the record is a bracket</span>
        </div>
        <div class="side">
          <div class="meta-row">
            {#if secondsLeft !== null}
              <div>
                <span class="k">Time left</span>
                <span class="v timer num" class:urgent={secondsLeft <= 10}
                  >{secondsLeft}<small>s</small></span
                >
              </div>
            {/if}
            <div>
              <span class="k">Got it</span>
              <span class="v num"
                >{gotItCount} <span class="muted of">/ {guessers.length}</span></span
              >
            </div>
          </div>
          <div class="yours">
            {#if active.album_image_url}
              <span class="plate"
                ><img src={active.album_image_url} alt="Cover of your song" width="96" height="96" /></span
              >
            {/if}
            <div>
              <h2>Your song is up</h2>
              <p class="muted">Watching the others guess. You don't score this round.</p>
            </div>
          </div>
          <section aria-labelledby="af">
            <div class="sect-h flush thin">
              <h2 id="af" class="sm-h">Attempts so far</h2>
              <span class="side num"
                >{room.pickerAttempts.length}
                {room.pickerAttempts.length === 1 ? 'attempt' : 'attempts'}</span
              >
            </div>
            {#if room.pickerAttempts.length === 0}
              <p class="muted empty">No guesses yet.</p>
            {:else}
              <ol class="feed" aria-live="polite">
                {#each [...room.pickerAttempts].reverse() as a, i (room.pickerAttempts.length - 1 - i)}
                  {@const k = attemptKind(a)}
                  <li class:new={i === 0}>
                    <span class="who">{usernameOf(a.user_id)}</span>
                    <span class="at">@ {brackets[a.bracket_index]} s</span>
                    <span class="what">
                      <span class="gt" class:muted={k === 'skip'}
                        >{k === 'skip' ? '—' : a.guess_text}</span
                      >
                      <span class="res {k}">
                        {#if k === 'correct'}<Icon name="check" size="sm" />correct
                        {:else if k === 'hint'}hint matched
                        {:else if k === 'wrong'}wrong
                        {:else}skipped{/if}
                      </span>
                    </span>
                  </li>
                {/each}
              </ol>
            {/if}
          </section>
        </div>
      {:else}
        <div class="disc-a">
          <!-- The proxy applies the blur server-side keyed off the
               requesting player's bracket, so the unblurred bytes never
               reach the wire. The ?b=… suffix is purely a cache-bust so
               the browser refetches when we cross into a new bracket. -->
          <Record
            brackets={brackets}
            mode={myFinished
              ? myFinished.outcome === 'correct'
                ? 'done'
                : 'out'
              : 'guess'}
            bracket={myBracket}
            cover={active.album_image_url
              ? `${active.album_image_url}?b=${myBracket}${myFinished ? "-done" : ""}`
              : null}
            centre="Bracket {myBracket + 1}"
            centre2="OF {brackets.length}"
            {deck}
            progress={clipProgress}
            label="Clip brackets: {brackets.join(', ')} seconds. Current: {currentBracketSec} s."
          />
        </div>

        {#if myFinished}
          <div class="deck">
            <span class="muted">
              {myFinished.outcome === 'correct'
                ? `Got it at ${currentBracketSec} s · bracket ${myBracket + 1} of ${brackets.length}`
                : 'All brackets used'}
            </span>
            <VolumeControl />
          </div>
        {:else}
          <div class="deck">
            <button
              type="button"
              class="play"
              onclick={togglePlayback}
              aria-label={playing ? 'Pause' : `Play ${currentBracketSec} second clip`}
            >
              <span class="k"><Icon name={playing ? 'pause' : 'play'} filled /></span>
              <span class="pl">{playing ? 'Pause' : `Play ${currentBracketSec} s`}</span>
            </button>
            <span class="clock" aria-live="off"
              >{playbackSec.toFixed(1)}
              <span class="of">/ {currentBracketSec.toFixed(1)} s</span></span
            >
            <VolumeControl />
          </div>
        {/if}

        <audio
          bind:this={audio}
          onplay={onAudioPlay}
          onpause={onAudioPause}
          onended={onAudioEnded}
          onerror={onAudioError}
        ></audio>

        <div class="side">
          <div class="meta-row">
            {#if secondsLeft !== null}
              <div>
                <span class="k">Time left</span>
                <span class="v timer num" class:urgent={secondsLeft <= 10}
                  >{secondsLeft}<small>s</small></span
                >
              </div>
            {/if}
            {#if active.picker_ids.length > 0}
              <div>
                <span class="k">Picked by</span>
                <span class="v">{pickerLabel}</span>
              </div>
            {/if}
          </div>

          {#if myFinished}
            {#if myFinished.outcome === 'correct'}
              <div class="result-plate ok" role="status">
                <h2>Correct!</h2>
                <span class="big"
                  >+{myFinished.points} {myFinished.points === 1 ? 'pt' : 'pts'}</span
                >
                <p>
                  You named it at {currentBracketSec} s. The song is revealed to
                  everyone when the round ends.
                </p>
              </div>
            {:else}
              <div class="result-plate out" role="status">
                <h2>Out of brackets.</h2>
                <span class="big">0 pts</span>
                <p class="muted">
                  All {brackets.length} clips used. The song is revealed when the
                  round ends.
                </p>
              </div>
            {/if}
            {#if myAttempts.length > 0}
              <section aria-labelledby="ya">
                <h3 id="ya" class="att-h">Your attempts</h3>
                {@render attemptList()}
              </section>
            {/if}
            {#if stillGuessing.length > 0}
              <p class="muted">
                Waiting for {stillGuessing.length}
                {stillGuessing.length === 1 ? 'other' : 'others'} ·
                {formatList(stillGuessing.map((p) => p.user.username))}
                {stillGuessing.length === 1 ? 'is' : 'are'} still guessing.
              </p>
            {/if}
          {:else}
            <section class="att-sec" aria-labelledby="ya">
              <h3 id="ya" class="att-h">
                Your attempts <span class="muted num att-n"
                  >· {myAttempts.length} of {brackets.length}</span
                >
              </h3>
              {#if myAttempts.length === 0}
                <p class="muted empty">None yet. Play the clip, then guess or skip.</p>
              {:else}
                {@render attemptList()}
              {/if}
            </section>

            <section class="guess" aria-labelledby="gq">
              <h3 id="gq" class="sr">Guess the song</h3>
              <div class="guess-row">
                <div class="input-icon grow">
                  <Icon name="search" />
                  <label class="sr" for="gi">Search the song you think it is</label>
                  <input
                    id="gi"
                    class="input"
                    placeholder="Search the song you think it is…"
                    autocomplete="off"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={searchResults.length > 0}
                    aria-controls="glb"
                    aria-activedescendant={searchResults.length > 0
                      ? `gr${highlightedIndex}`
                      : undefined}
                    bind:value={query}
                    oninput={onQueryInput}
                    onkeydown={onSearchKeyDown}
                    disabled={submitting}
                  />
                </div>
                <button
                  type="button"
                  class="iconbtn"
                  onclick={() => (showMatchingHelp = !showMatchingHelp)}
                  aria-label="How are guesses matched?"
                  aria-expanded={showMatchingHelp}
                >
                  <Icon name="help" />
                </button>
              </div>
              {#if lastResult && !lastResult.correct}
                <p class="notq gap-t" role="status">
                  <Icon name="x" size="sm" />Not quite — bracket advanced.
                </p>
              {/if}
              {#if showMatchingHelp}
                <div class="help gap-t">
                  <h3>How guesses are matched</h3>
                  A guess counts when both the <b>title</b> and <b>artist</b> match
                  the picked track. Comparison is case-insensitive and ignores
                  punctuation, so different remasters, radio edits and live
                  versions all count as the same song. Parenthetical sections like
                  <i>(Remastered 2009)</i> and <i>feat.</i> credits are stripped
                  before comparing. Different songs sharing a title (e.g. Adele's
                  “Hello” vs. Lionel Richie's) won't match because the artist
                  differs.
                </div>
              {/if}
              {#if searching}
                <p class="hint" role="status">Searching…</p>
              {/if}
              <ul
                bind:this={resultListEl}
                class="lb"
                class:none={searchResults.length === 0}
                id="glb"
                role="listbox"
                aria-label="Matching songs"
              >
                {#each searchResults as r, i (r.track_id)}
                  <li
                    role="option"
                    id="gr{i}"
                    tabindex="-1"
                    aria-selected={highlightedIndex === i}
                    aria-disabled={submitting}
                    onclick={() => {
                      if (!submitting) pickGuess(r);
                    }}
                    onkeydown={(e) => {
                      if (e.key === 'Enter' && !submitting) pickGuess(r);
                    }}
                  >
                    <span class="opt">
                      <span class="t">{r.title}</span>
                      <span class="a">{r.artist}</span>
                    </span>
                    <span class="kbd"><Icon name="enter" size="sm" />Guess</span>
                  </li>
                {/each}
              </ul>
              {#if searchResults.length > 0}
                <div class="lb-foot">
                  <span><kbd>↑</kbd> <kbd>↓</kbd> to move · <kbd>Enter</kbd> to guess</span>
                  <span class="num"
                    >{searchResults.length}
                    {searchResults.length === 1 ? 'result' : 'results'}</span
                  >
                </div>
              {/if}
              {#if error}
                <p class="field-err" role="alert"><Icon name="alert" size="sm" />{error}</p>
              {/if}
            </section>

            <div class="skiprow">
              <span class="muted skip-note">Every wrong guess or skip unlocks a longer clip.</span>
              <button type="button" class="btn btn-line" disabled={submitting} onclick={skip}>
                <Icon name="skip" size="sm" />{nextBracketSec !== null
                  ? `Skip to ${nextBracketSec} s`
                  : 'Give up'}
              </button>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </main>
{:else}
  <main class="wrap">
    <div class="round">
      <div class="disc-a">
        <Record
          brackets={roomData.settings.guess_brackets_seconds}
          mode="setup"
          centre="Up next"
          centre2="GET READY"
          label="Setting up the next round"
        />
      </div>
      <div class="deck">
        <span class="muted">The clip loads for everyone at the same moment.</span>
      </div>
      <div class="side" role="status">
        <h2 class="setup-h">Setting up the next round…</h2>
        <p class="muted setup-p">Get your guessing hand ready.</p>
        <div class="indet"><i></i></div>
      </div>
    </div>
  </main>
{/if}

{#snippet attemptList()}
  <ol class="attempts">
    {#each myAttempts as a, i (i)}
      {@const k = attemptKind(a)}
      <li class="att {k}" class:new={i === myAttempts.length - 1}>
        <span class="b">{brackets[a.bracket_index]} s</span>
        <span class="g" title={k === 'skip' ? 'Skipped' : (a.guess_text ?? '')}
          >{k === 'skip' ? 'Skipped' : a.guess_text}</span
        >
        <span class="o">
          {#if k === 'wrong'}<Icon name="x" size="sm" />wrong
          {:else if k === 'skip'}<Icon name="skip" size="sm" />skipped
          {:else if k === 'hint'}right {roomData.settings.hint_field === 'album' ? 'album' : 'artist'}
          {:else}<Icon name="check" size="sm" />correct{/if}
        </span>
      </li>
    {/each}
  </ol>
{/snippet}

<style>
  .grow {
    flex: 1;
  }
  .gap-t {
    margin-top: 8px;
  }
  .att-h {
    font-size: 1rem;
    margin-bottom: 8px;
  }
  .att-n {
    font-weight: 500;
  }
  .empty {
    font-size: 0.9375rem;
    padding: 8px 0;
  }
  .skip-note {
    font-size: 0.9375rem;
  }
  .deck-note {
    font-size: 0.875rem;
  }
  .meta-row .of {
    font-weight: 500;
  }
  .lb.none {
    display: none;
  }
  .lb .opt {
    min-width: 0;
  }
  .lb li[aria-disabled='true'] {
    cursor: progress;
    opacity: 0.6;
  }
  .sect-h.flush {
    margin-bottom: 0;
  }
  .sect-h.thin {
    border-bottom-width: 2px;
  }
  .sm-h {
    font-size: 1.125rem;
  }
  .spec-h {
    font-size: 2rem;
    margin-bottom: 12px;
  }
  .spec-p {
    font-size: 1.125rem;
    max-width: 40ch;
  }
  .spec-board {
    font-size: 1rem;
  }
  .spec-board td.spec-rk {
    width: 2.5rem;
    font-weight: 700;
    padding-left: 0;
  }
  .spec-nm {
    font-weight: 600;
  }
  .spec-board td.spec-pt {
    font-weight: 700;
    padding-right: 0;
  }
  .setup-h {
    font-size: 2.25rem;
  }
  .setup-p {
    font-size: 1.125rem;
  }
</style>
