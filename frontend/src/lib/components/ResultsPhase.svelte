<script lang="ts">
  import { api, APIError } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { room } from '$lib/ws.svelte';
  import type { Room, ScoreboardEntry } from '$lib/types';
  import Icon from './Icon.svelte';

  let { roomData }: { roomData: Room } = $props();

  let scoreboard = $state<ScoreboardEntry[] | null>(null);
  let restarting = $state(false);
  let error = $state<string | null>(null);

  const isLeader = $derived(auth.user?.id === roomData.leader_id);

  async function load() {
    try {
      scoreboard = await api.results(roomData.id);
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    }
  }

  $effect(() => {
    if (room.finalScoreboard) {
      scoreboard = room.finalScoreboard;
    } else {
      load();
    }
  });

  async function restart() {
    restarting = true;
    error = null;
    try {
      await api.restart(roomData.id);
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    } finally {
      restarting = false;
    }
  }

  const meId = $derived(auth.user?.id ?? '');
  const winner = $derived(scoreboard?.[0] ?? null);
  const maxScore = $derived(Math.max(1, ...(scoreboard ?? []).map((e) => e.score)));
  const fmt = (n: number) => n.toLocaleString('en-US');
  const isSpectator = (id: string) =>
    roomData.players.find((p) => p.user.id === id)?.spectating ?? false;

  // Text running round the winner roundel.
  const ringText = $derived(
    winner
      ? [
          'WINNER',
          roomData.name?.toUpperCase(),
          roomData.code ? `SLOMP-${roomData.code}` : null,
          `${fmt(winner.score)} PTS`,
          'SIDE A',
        ]
          .filter(Boolean)
          .join(' · ') + ' ·'
      : ''
  );
  // Shrink the winner's name so long usernames stay inside the label.
  const nameSize = $derived(
    winner ? Math.min(64, 290 / (0.56 * Math.max(1, winner.user.username.length))) : 64
  );
</script>

<main class="wrap">
  {#if !scoreboard}
    <p class="muted" role="status">Loading…</p>
    {#if error}
      <p class="field-err" role="alert"><Icon name="alert" size="sm" />{error}</p>
    {/if}
  {:else}
    <div class="final">
      {#if winner}
        <div class="winner">
          <svg
            viewBox="0 0 440 440"
            role="img"
            aria-label="Winner: {winner.user.username}, {fmt(winner.score)} points"
          >
            <defs>
              <path
                id="wtp"
                d="M220 220 m-196 0 a196 196 0 1 1 392 0 a196 196 0 1 1 -392 0"
              />
            </defs>
            <circle cx="220" cy="220" r="220" fill="var(--tangerine)" />
            <circle cx="220" cy="220" r="212" fill="none" stroke="var(--ink)" stroke-width="1" />
            <circle cx="220" cy="220" r="180" fill="none" stroke="var(--ink)" stroke-width="1" />
            <text font-size="14" font-weight="600" letter-spacing="3" fill="var(--ink)"
              ><textPath href="#wtp" textLength="1220" lengthAdjust="spacing">{ringText}</textPath
              ></text
            >
            <circle cx="220" cy="220" r="164" fill="none" stroke="var(--ink)" stroke-width="10" />
            <circle cx="220" cy="220" r="148" fill="none" stroke="var(--ink)" stroke-width="1" />
            <text
              x="220"
              y="236"
              text-anchor="middle"
              font-size={nameSize}
              font-weight="700"
              fill="var(--ink)"
              letter-spacing="-2">{winner.user.username}</text
            >
            <text
              x="220"
              y="278"
              text-anchor="middle"
              font-size="22"
              font-weight="600"
              fill="var(--ink)"
              class="tnum">{fmt(winner.score)} pts</text
            >
          </svg>
        </div>
      {/if}
      <section aria-labelledby="fr">
        <div class="sect-h fr-h">
          <h2 id="fr">Final results</h2>
          <span class="side"
            >{scoreboard.length} {scoreboard.length === 1 ? 'player' : 'players'}</span
          >
        </div>
        <table class="board">
          <thead>
            <tr><th class="rk-h">#</th><th>Player</th><th class="r">Points</th></tr>
          </thead>
          <tbody>
            {#each scoreboard as entry, i (entry.user.id)}
              {@const isMe = entry.user.id === meId}
              <tr class:first={i === 0} class:me={isMe}>
                <td class="rk">{i + 1}</td>
                <td>
                  <div class="nm">
                    {entry.user.username}
                    {#if isMe}<span class="tag you">you</span>{/if}
                    {#if isSpectator(entry.user.id)}<span class="tag">spectated</span>{/if}
                  </div>
                  <div class="bar">
                    <i style="width:{((Math.max(0, entry.score) / maxScore) * 100).toFixed(1)}%"></i>
                  </div>
                </td>
                <td class="r pt">{fmt(entry.score)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if error}
          <p class="field-err" role="alert"><Icon name="alert" size="sm" />{error}</p>
        {/if}
        <div class="after">
          {#if isLeader}
            <button
              type="button"
              class="btn btn-lg btn-phase"
              data-phase="results"
              onclick={restart}
              disabled={restarting}
            >
              <Icon name="refresh" size="sm" />{restarting
                ? 'Resetting…'
                : 'Play again (back to lobby)'}
            </button>
          {:else}
            <p class="muted wait">Waiting for the leader to start a new round…</p>
          {/if}
        </div>
      </section>
    </div>
  {/if}
</main>

<style>
  .fr-h {
    border: 0;
    padding-bottom: 4px;
    margin-bottom: 12px;
  }
  .fr-h h2 {
    font-size: 2rem;
  }
  .rk-h {
    width: 3.5rem;
  }
  .tnum {
    font-variant-numeric: tabular-nums;
  }
  .wait {
    font-size: 1.0625rem;
  }
  .board .nm {
    display: flex;
    align-items: center;
    gap: var(--m);
    flex-wrap: wrap;
  }
</style>
