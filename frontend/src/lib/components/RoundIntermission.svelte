<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { volume } from '$lib/volume.svelte';
  import type { ScoreboardEntry } from '$lib/types';
  import VolumeControl from './VolumeControl.svelte';
  import Icon from './Icon.svelte';

  let {
    result,
    meId,
    pickerIds = [],
    pickedBy = null,
  }: {
    result: {
      title: string;
      artist: string;
      album_image_url: string | null;
      full_audio_url: string | null;
      scoreboard: ScoreboardEntry[];
      intermission_ends_at: number;
      is_last_round: boolean;
    };
    meId: string;
    /** Who picked the song that just ended, when known. */
    pickerIds?: string[];
    pickedBy?: string | null;
  } = $props();

  // Hold the previous-ranked list briefly, then reorder to the new ranks so
  // FLIP can animate the rows sliding into their new positions.
  let showNew = $state(false);
  let now = $state(Date.now());
  let audio: HTMLAudioElement | null = $state(null);
  let audioBlocked = $state(false);

  const reorderDelayMs = 900;
  const reorderTimer = setTimeout(() => {
    showNew = true;
  }, reorderDelayMs);

  const tick = setInterval(() => {
    now = Date.now();
  }, 100);

  onDestroy(() => {
    clearTimeout(reorderTimer);
    clearInterval(tick);
    if (audio) {
      audio.pause();
      audio.src = '';
    }
  });

  $effect(() => {
    if (!audio || !result.full_audio_url) return;
    audio.src = result.full_audio_url;
    audio.play().catch(() => {
      // Autoplay blocked (e.g. first interaction not yet); show manual play.
      audioBlocked = true;
    });
  });

  $effect(() => {
    // Honor the shared volume the player set during the round, and keep the
    // preview in sync while the slider moves.
    if (audio) audio.volume = volume.level;
  });

  async function manualPlay() {
    if (!audio) return;
    try {
      await audio.play();
      audioBlocked = false;
    } catch {
      audioBlocked = true;
    }
  }

  // Build entries with previous and new ranks so we can show movement arrows.
  type Row = ScoreboardEntry & {
    prev: number;
    delta: number;
    prevRank: number;
    newRank: number;
  };

  const rows: Row[] = $derived.by(() => {
    const entries = result.scoreboard;
    const byPrev = [...entries].sort((a, b) => {
      const pa = a.previous_score ?? a.score;
      const pb = b.previous_score ?? b.score;
      return pb - pa || a.user.username.localeCompare(b.user.username);
    });
    const byNew = [...entries].sort(
      (a, b) =>
        b.score - a.score || a.user.username.localeCompare(b.user.username)
    );
    const prevRankMap = new Map(byPrev.map((e, i) => [e.user.id, i]));
    const newRankMap = new Map(byNew.map((e, i) => [e.user.id, i]));
    return entries.map((e) => {
      const prev = e.previous_score ?? e.score;
      return {
        ...e,
        prev,
        delta: e.score - prev,
        prevRank: prevRankMap.get(e.user.id) ?? 0,
        newRank: newRankMap.get(e.user.id) ?? 0,
      };
    });
  });

  const sortedRows: Row[] = $derived.by(() => {
    const key: (r: Row) => number = showNew
      ? (r) => r.newRank
      : (r) => r.prevRank;
    return [...rows].sort((a, b) => key(a) - key(b));
  });

  const secondsLeft = $derived(
    Math.max(0, Math.ceil((result.intermission_ends_at - now) / 1000))
  );

  // The draining ring runs from "now" (when the intermission screen mounts)
  // down to intermission_ends_at.
  const totalMs = untrack(() => Math.max(1, result.intermission_ends_at - Date.now()));
  const drainOffset = $derived(
    (100 * (1 - Math.max(0, result.intermission_ends_at - now) / totalMs)).toFixed(1)
  );

  let previewPlaying = $state(false);

  function togglePreview() {
    if (!audio) return;
    if (previewPlaying) audio.pause();
    else manualPlay();
  }
</script>

<main class="wrap">
  <div class="reveal">
    <section aria-labelledby="rv">
      <div class="credit">
        {#if result.album_image_url}
          <span class="plate"
            ><img
              src={result.album_image_url}
              alt="Cover of {result.title} by {result.artist}"
            /></span
          >
        {/if}
        <div>
          <h2 id="rv">{result.title}</h2>
          <p class="artist">{result.artist}</p>
          {#if pickedBy}
            <p class="by"><span class="tag">picked by {pickedBy}</span></p>
          {/if}
        </div>
      </div>

      {#if result.full_audio_url}
        <audio
          bind:this={audio}
          preload="auto"
          onplay={() => (previewPlaying = true)}
          onpause={() => (previewPlaying = false)}
          onended={() => (previewPlaying = false)}
        ></audio>
        <div class="nowbar">
          <button
            type="button"
            class="iconbtn"
            aria-pressed={previewPlaying}
            aria-label={previewPlaying ? 'Pause preview' : 'Play preview'}
            onclick={togglePreview}
          >
            <Icon name={previewPlaying ? 'pause' : 'play'} filled />
          </button>
          <span class="np">
            {previewPlaying
              ? 'Preview playing · Deezer'
              : audioBlocked
                ? 'Autoplay was blocked. Press play for the preview.'
                : 'Preview paused'}
          </span>
          <VolumeControl />
        </div>
      {/if}

      <div class="drain" role="timer" aria-live="off">
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="34" fill="var(--tangerine)" />
          <circle cx="36" cy="36" r="27" fill="none" stroke="var(--ink)" stroke-width="1" />
          <circle
            cx="36"
            cy="36"
            r="27"
            fill="none"
            stroke="var(--ink)"
            stroke-width="8"
            pathLength="100"
            stroke-dasharray="100"
            stroke-dashoffset={drainOffset}
            transform="rotate(-90 36 36)"
          />
          <circle cx="36" cy="36" r="4" fill="var(--ink)" />
        </svg>
        <span class="lbl">
          {result.is_last_round ? 'Final results in' : 'Next round in'}
          <span class="num">{secondsLeft}</span> s
        </span>
      </div>
    </section>

    <section aria-labelledby="st">
      <div class="stand-h" id="st">
        <span class="r">#</span><span></span><span>Standings</span><span class="r">Round</span><span
          class="r">Total</span
        >
      </div>
      <ol class="stand" class:settled={showNew}>
        {#each sortedRows as r (r.user.id)}
          {@const rankShift = r.prevRank - r.newRank}
          {@const isMe = r.user.id === meId}
          <li animate:flip={{ duration: 600 }} class:me={isMe}>
            <span class="rk num">{(showNew ? r.newRank : r.prevRank) + 1}</span>
            {#if rankShift > 0}
              <span class="mv up"
                ><Icon name="up" filled size="sm" />{rankShift}<span class="sr"> places up</span></span
              >
            {:else if rankShift < 0}
              <span class="mv dn"
                ><Icon name="down" filled size="sm" />{-rankShift}<span class="sr"> places down</span></span
              >
            {:else}
              <span class="mv eq"><Icon name="dash" size="sm" /><span class="sr">no change</span></span>
            {/if}
            <span class="nm">
              <span>{r.user.username}</span>
              {#if isMe}<span class="tag you">you</span>{/if}
              {#if pickerIds.includes(r.user.id)}<span class="tag">picker</span>{/if}
            </span>
            <span class="gain" class:zero={r.delta <= 0}>+{Math.max(0, r.delta)}</span>
            <span class="tot num">{(showNew ? r.score : r.prev).toLocaleString('en-US')}</span>
          </li>
        {/each}
      </ol>
    </section>
  </div>
</main>

<style>
  .drain {
    margin-top: 32px;
  }
  .credit:not(:has(.plate)) {
    grid-template-columns: minmax(0, 1fr);
  }
</style>
