<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import { APIError } from '$lib/api';
  import { getArtists, searchArtists } from '$lib/deezer';
  import type { ArtistSummary } from '$lib/types';
  import Icon from './Icon.svelte';

  let {
    selected = $bindable(),
    readonly = false,
  }: {
    selected: string[];
    readonly?: boolean;
  } = $props();

  let query = $state('');
  let results = $state<ArtistSummary[]>([]);
  let searching = $state(false);
  let error = $state<string | null>(null);
  let highlightedIndex = $state(0);
  let resultListEl: HTMLUListElement | null = $state(null);

  // Cache id → ArtistSummary so we can render chips for selected ids.
  let cache = $state<Record<string, ArtistSummary>>({});
  // Track ids we've already requested so we don't refetch on every effect run.
  let requested = new SvelteSet<string>();

  let timer: ReturnType<typeof setTimeout> | null = null;

  // When `selected` contains ids we've never seen (e.g. settings loaded
  // from the server after a reload or game restart), fetch their details
  // so the chips render with names/images instead of truncated ids.
  $effect(() => {
    const missing = selected.filter(
      (id) => !cache[id] && !requested.has(id),
    );
    if (missing.length === 0) return;
    for (const id of missing) requested.add(id);
    getArtists(missing)
      .then((artists) => {
        for (const a of artists) cache[a.id] = a;
      })
      .catch(() => {
        for (const id of missing) requested.delete(id);
      });
  });

  function onInput() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(runSearch, 300);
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
      const a = results[highlightedIndex];
      if (a) add(a);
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
      results = await searchArtists(q);
      for (const a of results) cache[a.id] = a;
    } catch (e) {
      error = e instanceof APIError ? e.message : (e as Error).message;
    } finally {
      searching = false;
    }
  }

  function add(a: ArtistSummary) {
    if (!selected.includes(a.id)) {
      cache[a.id] = a;
      selected = [...selected, a.id];
    }
    query = '';
    results = [];
  }

  function remove(id: string) {
    selected = selected.filter((x) => x !== id);
  }
</script>

<div>
  {#if readonly}
    <span class="label">Required artists</span>
  {:else}
    <label class="label" for="artist-search">Required artists</label>
  {/if}

  {#if readonly && selected.length === 0}
    <p class="muted any">Any artist allowed.</p>
  {:else}
    <div class="ms" class:ro={readonly}>
      {#each selected as id (id)}
        {@const a = cache[id]}
        {@const name = a?.name ?? id.slice(0, 8)}
        <span class="chip" class:ro={readonly}>
          {name}
          {#if !readonly}
            <button type="button" aria-label="Remove {name}" onclick={() => remove(id)}>
              <Icon name="x" size="sm" />
            </button>
          {/if}
        </span>
      {/each}
      {#if !readonly}
        <input
          id="artist-search"
          placeholder="Search an artist…"
          autocomplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={results.length > 0}
          aria-controls="artist-results"
          aria-activedescendant={results.length > 0 ? `artist-opt-${highlightedIndex}` : undefined}
          bind:value={query}
          oninput={onInput}
          onkeydown={onSearchKeyDown}
        />
      {/if}
    </div>
  {/if}

  {#if !readonly}
    {#if searching}
      <p class="hint" aria-live="polite">Searching…</p>
    {/if}

    {#if error}
      <p class="field-err" role="alert"><Icon name="alert" size="sm" />{error}</p>
    {/if}

    {#if results.length > 0}
      <ul bind:this={resultListEl} id="artist-results" class="results" role="listbox" aria-label="Artists">
        {#each results as a, i (a.id)}
          {@const added = selected.includes(a.id)}
          <li id="artist-opt-{i}" role="option" aria-selected={highlightedIndex === i}>
            <button
              type="button"
              tabindex="-1"
              class:hl={highlightedIndex === i}
              disabled={added}
              onclick={() => add(a)}
            >
              {#if a.image_url}
                <img src={a.image_url} alt="" width="32" height="32" />
              {:else}
                <span class="ph"></span>
              {/if}
              <span class="nm">{a.name}</span>
              {#if added}
                <span class="st"><Icon name="check" size="sm" />added</span>
              {:else}
                <Icon name="plus" size="sm" />
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  <p class="hint">Picks must be by one of these artists. Leave empty to allow anyone.</p>
</div>

<style>
  .any {
    font-size: 0.9375rem;
  }
  .results {
    list-style: none;
    margin: 6px 0 0;
    padding: 4px;
    max-height: 240px;
    overflow-y: auto;
    overflow-x: hidden;
    border: 2px solid var(--rule-2);
    border-radius: 4px;
    background: var(--ink-2);
  }
  .results button {
    appearance: none;
    font: inherit;
    width: 100%;
    display: flex;
    align-items: center;
    gap: calc(1.5 * var(--m));
    padding: 6px 8px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--cream);
    text-align: left;
    cursor: pointer;
  }
  .results button:hover:not(:disabled),
  .results button.hl {
    background: var(--rule);
  }
  .results button:disabled {
    cursor: default;
    color: var(--cream-2);
  }
  .results img,
  .results .ph {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    flex: none;
    background: var(--rule);
    object-fit: cover;
  }
  .nm {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .st {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.8125rem;
    color: var(--green-t);
  }
</style>
