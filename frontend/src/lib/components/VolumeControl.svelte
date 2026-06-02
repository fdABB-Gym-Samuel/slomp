<script lang="ts">
  import { volume } from '$lib/volume.svelte';
</script>

<div class="flex w-full max-w-xs items-center gap-2 px-2">
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    class="h-4 w-4 flex-shrink-0 text-text-muted"
    aria-hidden="true"
  >
    {#if volume.level === 0}
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="23" y1="9" x2="17" y2="15" />
      <line x1="17" y1="9" x2="23" y2="15" />
    {:else}
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      {#if volume.level > 0.5}
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      {/if}
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    {/if}
  </svg>
  <input
    type="range"
    min="0"
    max="1"
    step="0.01"
    bind:value={volume.level}
    class="h-1 flex-1 cursor-pointer accent-accent"
    aria-label="Volume"
  />
</div>
