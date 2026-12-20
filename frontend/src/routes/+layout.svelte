<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { auth } from '$lib/auth.svelte';
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';

  let { children } = $props();

  onMount(async () => {
    await auth.refresh();
  });
</script>

{#if auth.loading}
  <div class="screen on">
    <header class="band plain">
      <div class="wrap band-in" style="grid-template-columns:auto 1fr auto">
        <a class="wordmark" href="/">slomp</a><span></span>
      </div>
    </header>
    <div class="center">
      <div class="status-plate" role="status">
        <h2>Loading…</h2>
        <div class="indet"><i></i></div>
      </div>
    </div>
  </div>
{:else}
  {@render children()}
{/if}

<ConfirmDialog />
