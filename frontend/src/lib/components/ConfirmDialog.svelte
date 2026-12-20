<script lang="ts">
  import { confirmStore } from '$lib/confirm.svelte';

  function onKeydown(e: KeyboardEvent) {
    if (!confirmStore.current) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      confirmStore.answer(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      confirmStore.answer(true);
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if confirmStore.current}
  {@const c = confirmStore.current}
  <div
    class="scrim"
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-title"
    tabindex="-1"
  >
    <!-- Click-to-dismiss backdrop. Escape on window:keydown handles the
         keyboard equivalent, so the visual layer is fine to be a button. -->
    <button
      type="button"
      class="backdrop"
      aria-label="Cancel"
      tabindex="-1"
      onclick={() => confirmStore.answer(false)}
    ></button>
    <div class="dialog" class:danger={c.danger}>
      <div class="dialog-h"><h2 id="confirm-title">{c.title}</h2></div>
      {#if c.body}
        <div class="dialog-b"><p>{c.body}</p></div>
      {/if}
      <div class="dialog-f" class:nobody={!c.body}>
        <button
          type="button"
          class="btn btn-line"
          onclick={() => confirmStore.answer(false)}
        >
          {c.cancelLabel}
        </button>
        <!-- svelte-ignore a11y_autofocus -->
        <button
          type="button"
          class="btn {c.danger ? 'btn-danger' : 'btn-phase'}"
          autofocus
          onclick={() => confirmStore.answer(true)}
        >
          {c.confirmLabel}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    background: transparent;
    border: 0;
    cursor: default;
  }
  .dialog {
    position: relative;
  }
  /* Without a body the footer would sit flush against the header. */
  .dialog-f.nobody {
    padding-top: calc(3 * var(--m));
  }
</style>
