<script lang="ts" module>
  export interface SettingsChange {
    label: string;
    /** "old → new" when both sides are short scalars, otherwise null. */
    detail: string | null;
  }
</script>

<script lang="ts">
  import { api, APIError } from '$lib/api';
  import type { HintField, ObscureMode, Room, RoomSettings } from '$lib/types';
  import ArtistMultiSelect from './ArtistMultiSelect.svelte';
  import Icon from './Icon.svelte';

  // The sticky save bar is rendered by LobbyPhase after its <main> (so it can
  // span the viewport); it reads `changes` / `error` / `saving` through the
  // bindable props below and calls the exported `save()` / `discard()`.
  let {
    roomData,
    readonly = false,
    dirty = $bindable(false),
    changes = $bindable<SettingsChange[]>([]),
    error = $bindable<string | null>(null),
    saving = $bindable(false),
  }: {
    roomData: Room;
    readonly?: boolean;
    dirty?: boolean;
    changes?: SettingsChange[];
    error?: string | null;
    saving?: boolean;
  } = $props();

  let local = $state<RoomSettings | null>(null);
  // Bracket clip lengths as edited (null = empty input).
  let brackets = $state<(number | null)[]>([]);
  // Per-bracket obscure strengths. EMPTY means "no override": the server
  // uses a mode-specific default ramp. Only materialised when the user
  // edits a strength cell.
  let strengths = $state<(number | null)[]>([]);
  // Bracket shown in the cover preview.
  let pv = $state(0);

  // Sync local from `roomData.settings` only when the server-side values
  // actually change. Without this, an unrelated room refetch (e.g. on
  // `player_left`, which produces a new `room` object with structurally
  // identical settings) would clobber the leader's unsaved edits.
  let lastServerSnapshot = '';
  $effect(() => {
    const snap = JSON.stringify(roomData.settings);
    if (snap === lastServerSnapshot) return;
    lastServerSnapshot = snap;
    resetFromServer();
  });

  function resetFromServer() {
    local = { ...roomData.settings, required_artists: [...roomData.settings.required_artists] };
    brackets = [...roomData.settings.guess_brackets_seconds];
    strengths = [...(roomData.settings.album_art_obscure_per_bracket_px ?? [])];
    error = null;
  }

  /** Reset every unsaved edit back to the server's settings. */
  export function discard() {
    resetFromServer();
  }

  // Strictly ascending positive numbers, at least one.
  function parseBrackets(list: (number | null)[]): number[] | null {
    if (list.length === 0) return null;
    if (list.some((n) => n == null || !Number.isFinite(n) || n <= 0)) return null;
    const parts = list as number[];
    for (let i = 1; i < parts.length; i++) {
      if (parts[i] <= parts[i - 1]) return null;
    }
    return parts;
  }

  // Empty list means "no override" — return [] (valid). Otherwise every
  // entry must be a finite number in range; length-vs-brackets is checked
  // in save() since it depends on the parsed brackets.
  function parseStrengths(list: (number | null)[], mode: ObscureMode): number[] | null {
    if (list.length === 0) return [];
    const min = mode === 'pixelate' ? 1 : 0;
    if (list.some((n) => n == null || !Number.isFinite(n) || n < min || n > 256)) return null;
    return list as number[];
  }

  // Mirrors backend `_obscure_intensity_for_player`'s default ramps
  // (blur radius 24 → 0; pixelate grid side 4 → 256), rounded the way
  // `cover.render` quantises the intensity.
  function defaultStrength(i: number, n: number, mode: ObscureMode): number {
    const t = i / Math.max(1, n - 1);
    return mode === 'pixelate'
      ? Math.round(Math.max(1, 4 + (256 - 4) * t))
      : Math.round(Math.max(0, 24 - 24 * t));
  }

  const mode = $derived<ObscureMode>(local?.album_art_obscure_mode ?? 'blur');
  const strengthLabel = $derived(mode === 'pixelate' ? 'Grid' : 'Blur');
  const strengthUnit = $derived(mode === 'pixelate' ? '×' : 'px');
  const showStrengths = $derived(!!local?.album_art_enabled && !!local?.album_art_unblur);

  // Value the server would use for bracket i right now.
  function effectiveStrength(i: number): number | null {
    if (strengths.length === brackets.length) return strengths[i] ?? null;
    return defaultStrength(i, brackets.length, mode);
  }

  function setStrength(i: number, v: number | null) {
    if (strengths.length !== brackets.length) {
      strengths = brackets.map((_, j) => defaultStrength(j, brackets.length, mode));
    }
    strengths[i] = v;
  }

  function setMode(m: ObscureMode) {
    if (!local || local.album_art_obscure_mode === m) return;
    local.album_art_obscure_mode = m;
    // Values mean different things per mode (blur radius vs grid side), so
    // fall back to the new mode's default ramp.
    strengths = [];
  }

  function addBracket() {
    const last = brackets[brackets.length - 1];
    const next = last && last > 0 ? Math.round(last * 2 * 2) / 2 : 1;
    brackets = [...brackets, next];
    if (strengths.length > 0) strengths = [...strengths, mode === 'pixelate' ? 256 : 0];
    pv = brackets.length - 1;
  }

  function removeBracket(i: number) {
    if (brackets.length <= 1) return;
    brackets = brackets.filter((_, j) => j !== i);
    if (strengths.length > 0) strengths = strengths.filter((_, j) => j !== i);
    pv = Math.min(pv, brackets.length - 1);
  }

  const parsedBrackets = $derived(parseBrackets(brackets));
  const bracketCellInvalid = $derived(
    brackets.map(
      (b, i) =>
        b == null ||
        !Number.isFinite(b) ||
        b <= 0 ||
        (i > 0 && brackets[i - 1] != null && b <= (brackets[i - 1] as number)),
    ),
  );
  const strengthsInvalid = $derived(parseStrengths(strengths, mode) === null);

  $effect(() => {
    if (pv > brackets.length - 1) pv = Math.max(0, brackets.length - 1);
  });

  // Log scale for the tick ruler (0.25 s at the left edge).
  const scaleMax = $derived(parsedBrackets ? parsedBrackets[parsedBrackets.length - 1] : 0);
  function scalePos(v: number): number {
    if (scaleMax <= 0.25) return 100;
    return Math.min(100, Math.max(0, (Math.log(v / 0.25) / Math.log(scaleMax / 0.25)) * 100));
  }

  function fmtList(list: number[]): string {
    return list.length ? list.join(', ') : 'default';
  }

  const modeLabel = (m: string) => (m === 'random' ? 'Random' : 'Classic');
  const effectLabel = (m: string) => (m === 'pixelate' ? 'Pixelate' : 'Blur');
  const hintLabel = (h: HintField) => ({ none: 'None', artist: 'Artist', album: 'Album' })[h];
  const onOff = (b: boolean) => (b ? 'on' : 'off');

  const changeList = $derived.by((): SettingsChange[] => {
    if (!local || readonly) return [];
    const s = roomData.settings;
    const out: SettingsChange[] = [];
    const scalar = (label: string, a: string | number, b: string | number, unit = '') => {
      if (a !== b) out.push({ label, detail: `${a} → ${b}${unit}` });
    };
    scalar('Game mode', modeLabel(s.game_mode), modeLabel(local.game_mode));
    scalar('Number of songs', s.random_song_count, local.random_song_count);
    scalar('Songs per player', s.songs_per_player, local.songs_per_player);
    scalar('Min popularity', s.min_popularity, local.min_popularity);
    if (
      local.required_artists.length !== s.required_artists.length ||
      local.required_artists.some((a, i) => a !== s.required_artists[i])
    ) {
      out.push({ label: 'Required artists', detail: null });
    }
    scalar('Show album art', onOff(s.album_art_enabled), onOff(local.album_art_enabled));
    scalar('Sharpen each bracket', onOff(s.album_art_unblur), onOff(local.album_art_unblur));
    scalar(
      'Reveal effect',
      effectLabel(s.album_art_obscure_mode),
      effectLabel(local.album_art_obscure_mode),
    );
    scalar('Hint field', hintLabel(s.hint_field), hintLabel(local.hint_field));
    scalar('Intermission', s.round_intermission_seconds, local.round_intermission_seconds, ' s');
    scalar('Round time limit', s.round_max_seconds, local.round_max_seconds, ' s');
    scalar('Lock after lobby', onOff(s.lock_after_lobby), onOff(local.lock_after_lobby));
    if (
      parsedBrackets === null ||
      parsedBrackets.length !== s.guess_brackets_seconds.length ||
      parsedBrackets.some((b, i) => b !== s.guess_brackets_seconds[i])
    ) {
      out.push({ label: 'Guess brackets', detail: null });
    }
    const parsedStrengths = parseStrengths(strengths, local.album_art_obscure_mode);
    const current = s.album_art_obscure_per_bracket_px ?? [];
    if (
      parsedStrengths === null ||
      parsedStrengths.length !== current.length ||
      parsedStrengths.some((b, i) => b !== current[i])
    ) {
      out.push({
        label: `${local.album_art_obscure_mode === 'pixelate' ? 'Grid' : 'Blur'} strengths`,
        detail: parsedStrengths ? `${fmtList(current)} → ${fmtList(parsedStrengths)}` : null,
      });
    }
    return out;
  });

  $effect(() => {
    changes = changeList;
  });
  $effect(() => {
    dirty = changeList.length > 0;
  });

  export async function save() {
    if (!local) return;
    const parsed = parseBrackets(brackets);
    if (!parsed) {
      error =
        'brackets must be positive numbers in strictly ascending order, e.g. 0.5, 1, 2.5, 5, 15, 30';
      return;
    }
    const obscure = parseStrengths(strengths, local.album_art_obscure_mode);
    if (obscure === null) {
      error =
        local.album_art_obscure_mode === 'pixelate'
          ? 'pixelation grid sizes must be numbers between 1 and 256'
          : 'blur values must be numbers between 0 and 256';
      return;
    }
    if (obscure.length > 0 && obscure.length !== parsed.length) {
      error = `obscure values must have one entry per bracket (got ${obscure.length}, expected ${parsed.length})`;
      return;
    }
    saving = true;
    error = null;
    try {
      await api.updateSettings(roomData.id, {
        ...local,
        guess_brackets_seconds: parsed,
        album_art_obscure_per_bracket_px: obscure,
      });
    } catch (e) {
      error = e instanceof APIError ? e.message : String(e);
    } finally {
      saving = false;
    }
  }

  // ---- cover preview (emulates backend/app/cover.py) ----
  const SAMPLE_COVER =
    'https://cdn-images.dzcdn.net/images/cover/9732751ce91d786dcf30069853697078/250x250-000000-80-0-0.jpg';
  const SAMPLE_SIZE = 250;
  const PV_SIZE = 144;

  const pvStrength = $derived(effectiveStrength(pv));
  // Server rounds the intensity before rendering.
  const pvValue = $derived(Math.max(0, Math.round(pvStrength ?? 0)));
  const pvGrid = $derived(Math.min(SAMPLE_SIZE, Math.max(1, pvValue)));

  let sampleImg: HTMLImageElement | null = null;
  let sampleReady = $state(false);
  let canvasEl = $state<HTMLCanvasElement | null>(null);

  $effect(() => {
    if (sampleImg) return;
    const img = new Image();
    // Cross-origin without CORS taints the canvas; we only ever draw it for
    // display and never read pixels back, so that's fine.
    img.onload = () => (sampleReady = true);
    img.src = SAMPLE_COVER;
    sampleImg = img;
  });

  $effect(() => {
    if (!canvasEl || !sampleReady || !sampleImg || mode !== 'pixelate') return;
    const n = pvGrid;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    canvasEl.width = n;
    canvasEl.height = n;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sampleImg, 0, 0, n, n);
  });

  const pvDesc = $derived(
    pvStrength == null
      ? '—'
      : mode === 'pixelate'
        ? pvGrid >= SAMPLE_SIZE
          ? 'sharp'
          : `${pvGrid} × ${pvGrid} grid`
        : pvValue === 0
          ? 'sharp'
          : `${pvValue} px blur`,
  );
</script>

{#snippet seg(
  name: string,
  opts: [string, string][],
  val: string,
  onpick: (v: string) => void,
  disabled = false,
)}
  <div class="seg" class:ro={readonly} role="group" aria-label={name}>
    {#each opts as [v, l] (v)}
      <button
        type="button"
        aria-pressed={v === val}
        disabled={readonly || disabled}
        onclick={() => onpick(v)}>{l}</button
      >
    {/each}
  </div>
{/snippet}

{#if local}
  {#if readonly}
    <div class="ro-note">
      <Icon name="lock" size="sm" />Only the leader can change settings. You'll see changes here as
      soon as they're saved.
    </div>
  {/if}
  <div class="set-grid">
    <div class="set-grp col">
      <section class="set-grp" aria-labelledby="g1">
        <div class="sect-h"><h2 id="g1">Game mode</h2></div>
        {@render seg(
          'Game mode',
          [
            ['classic', 'Classic'],
            ['random', 'Random'],
          ],
          local.game_mode,
          (v) => (local!.game_mode = v as RoomSettings['game_mode']),
        )}
        <p class="hint seg-hint">
          Classic: each player submits their own picks during a selection phase. Random: the server
          fills the queue with popular tracks (filtered by min popularity) and everyone guesses every
          song.
        </p>
      </section>

      <section class="set-grp" aria-labelledby="g2">
        <div class="sect-h"><h2 id="g2">Song pool</h2></div>
        <p class="lead">
          {#if local.game_mode === 'random'}
            Min popularity filters the random pool. Required artists only apply in classic mode.
          {:else}
            Controls which songs each player can submit during the picking phase.
          {/if}
        </p>
        <div class="two">
          {#if local.game_mode === 'random'}
            <div>
              <label class="label" for="random-song-count">Number of songs</label>
              <input
                id="random-song-count"
                class="input num"
                type="number"
                min="1"
                max="50"
                bind:value={local.random_song_count}
                disabled={readonly}
              />
            </div>
          {:else}
            <div>
              <label class="label" for="songs-per-player">Songs per player</label>
              <input
                id="songs-per-player"
                class="input num"
                type="number"
                min="1"
                max="10"
                bind:value={local.songs_per_player}
                disabled={readonly}
              />
            </div>
          {/if}
          <div>
            <label class="label" for="min-popularity">Min popularity</label>
            <div class="pop-row">
              <input
                id="min-popularity"
                type="range"
                min="0"
                max="100"
                bind:value={local.min_popularity}
                style="--v:{local.min_popularity}%"
                disabled={readonly}
              />
              <span class="val" aria-hidden="true">{local.min_popularity}</span>
            </div>
          </div>
        </div>
        {#if local.game_mode !== 'random'}
          <ArtistMultiSelect bind:selected={local.required_artists} {readonly} />
        {/if}
      </section>

      <section class="set-grp" aria-labelledby="g4">
        <div class="sect-h"><h2 id="g4">Pacing</h2></div>
        <div class="two">
          <div>
            <label class="label" for="round-intermission">Intermission</label>
            <div class="bk-cell">
              <input
                id="round-intermission"
                class="input num plain"
                type="number"
                min="0"
                max="30"
                bind:value={local.round_intermission_seconds}
                disabled={readonly}
              /><span class="u">s</span>
            </div>
            <p class="hint">Pause between rounds to reveal the song and the standings.</p>
          </div>
          <div>
            <label class="label" for="round-max">Round time limit</label>
            <div class="bk-cell">
              <input
                id="round-max"
                class="input num plain"
                type="number"
                min="10"
                max="600"
                bind:value={local.round_max_seconds}
                disabled={readonly}
              /><span class="u">s</span>
            </div>
            <p class="hint">Anyone still guessing when it runs out scores 0.</p>
          </div>
        </div>
      </section>
    </div>

    <div class="set-grp col">
      <section class="set-grp" aria-labelledby="g3">
        <div class="sect-h"><h2 id="g3">Round mechanics</h2></div>
        <p class="lead">How guesses are scored and what is revealed during a round.</p>

        <div>
          <span class="label">Reveal effect</span>
          {@render seg(
            'Reveal effect',
            [
              ['blur', 'Blur'],
              ['pixelate', 'Pixelate'],
            ],
            local.album_art_obscure_mode,
            (v) => setMode(v as ObscureMode),
            !showStrengths,
          )}
          <p class="hint">
            How the hidden cover is obscured. Switching resets the strengths below to that effect's
            default ramp.
          </p>
        </div>

        <div>
          <span class="label" id="bk-l">Guess brackets</span>
          <div class="bk" role="group" aria-labelledby="bk-l">
            <div class="bk-scale" aria-hidden="true">
              {#if parsedBrackets}
                {#each parsedBrackets as v, i (i)}
                  <span class="tick" style="left:{scalePos(v)}%"><span>{v} s</span></span>
                {/each}
              {/if}
            </div>
            <div class="bk-scroll">
              <div
                class="bk-table"
                style="grid-template-columns:auto repeat({brackets.length},minmax(var(--bkc),1fr)) auto"
              >
                {#each brackets as v, i (i)}
                  <div class="bk-head" class:sel={i === pv} style="grid-row:1;grid-column:{i + 2}">
                    <span>{i + 1}</span>
                    {#if !readonly}
                      <button
                        type="button"
                        disabled={brackets.length <= 1}
                        aria-label="Remove the {v ?? ''} s bracket"
                        title="Remove bracket"
                        onclick={() => removeBracket(i)}><Icon name="trash" size="sm" /></button
                      >
                    {/if}
                  </div>
                {/each}

                <span class="rh" style="grid-column:1;grid-row:2">Clip</span>
                {#each brackets as _, i (i)}
                  <div class="bk-cell" class:sel={i === pv} style="grid-row:2;grid-column:{i + 2}">
                    <label class="sr" for="bk{i}">Bracket {i + 1} clip length (seconds)</label>
                    <input
                      id="bk{i}"
                      class="input"
                      class:err={bracketCellInvalid[i]}
                      type="number"
                      step="0.5"
                      min="0"
                      bind:value={brackets[i]}
                      aria-invalid={bracketCellInvalid[i] || undefined}
                      disabled={readonly}
                      onfocus={() => (pv = i)}
                    /><span class="u">s</span>
                  </div>
                {/each}

                {#if showStrengths}
                  <span class="rh" style="grid-column:1;grid-row:3">{strengthLabel}</span>
                  {#each brackets as _, i (i)}
                    {@const sv = effectiveStrength(i)}
                    <div class="bk-cell" class:sel={i === pv} style="grid-row:3;grid-column:{i + 2}">
                      <label class="sr" for="bl{i}">
                        Bracket {i + 1}
                        {mode === 'pixelate' ? 'grid size' : 'blur radius (px)'}
                      </label>
                      <input
                        id="bl{i}"
                        class="input"
                        class:err={strengths.length > 0 &&
                          (sv == null || sv < (mode === 'pixelate' ? 1 : 0) || sv > 256)}
                        type="number"
                        min={mode === 'pixelate' ? 1 : 0}
                        max="256"
                        value={sv}
                        disabled={readonly}
                        onfocus={() => (pv = i)}
                        oninput={(e) => {
                          const raw = e.currentTarget.value;
                          setStrength(i, raw === '' ? null : Number(raw));
                        }}
                      /><span class="u">{strengthUnit}</span>
                    </div>
                  {/each}
                {/if}

                {#if !readonly}
                  <div class="bk-add" style="grid-column:{brackets.length + 2};grid-row:2/{showStrengths ? 4 : 3}">
                    <button
                      type="button"
                      class="btn btn-line"
                      aria-label="Add bracket"
                      title="Add bracket"
                      onclick={addBracket}><Icon name="plus" /></button
                    >
                  </div>
                {/if}
              </div>
            </div>

            {#if showStrengths && brackets.length > 0}
              <div class="bk-pv">
                <span class="bk-pv-img">
                  <span class="pv-frame" style="width:{PV_SIZE}px;height:{PV_SIZE}px">
                    {#if mode === 'pixelate'}
                      <canvas
                        bind:this={canvasEl}
                        width={pvGrid}
                        height={pvGrid}
                        aria-hidden="true"
                      ></canvas>
                    {:else}
                      <img
                        src={SAMPLE_COVER}
                        alt=""
                        width={PV_SIZE}
                        height={PV_SIZE}
                        style="filter:blur({(pvValue * PV_SIZE) / SAMPLE_SIZE}px)"
                      />
                    {/if}
                  </span>
                </span>
                <div class="bk-pv-ctl">
                  <p class="bk-pv-t" aria-live="polite">
                    Bracket {pv + 1} · {brackets[pv] ?? '—'} s · {pvDesc}
                  </p>
                  <p class="hint pv-hint">
                    Drag to see how {mode === 'pixelate' ? 'pixelated' : 'blurred'} the cover looks at
                    each bracket during a round.
                  </p>
                  <label class="sr" for="bk-scrub">Preview bracket</label>
                  <input
                    id="bk-scrub"
                    class="scrub"
                    type="range"
                    min="0"
                    max={Math.max(0, brackets.length - 1)}
                    step="1"
                    bind:value={pv}
                    style="--v:{brackets.length > 1 ? (pv / (brackets.length - 1)) * 100 : 0}%"
                  />
                  <div class="bk-pv-steps" aria-hidden="true">
                    {#each brackets as v, i (i)}<span>{v ?? '—'} s</span>{/each}
                  </div>
                </div>
              </div>
            {/if}
          </div>
          {#if !readonly && parsedBrackets === null}
            <p class="field-err" role="alert">
              <Icon name="alert" size="sm" />Clip lengths must be positive and strictly ascending.
            </p>
          {/if}
          {#if !readonly && showStrengths && strengthsInvalid}
            <p class="field-err" role="alert">
              <Icon name="alert" size="sm" />{mode === 'pixelate'
                ? 'Grid sizes must be between 1 and 256.'
                : 'Blur values must be between 0 and 256.'}
            </p>
          {/if}
          <p class="hint">
            Each wrong guess or skip unlocks the next, longer clip. Strictly ascending; the last value
            caps the clip.
            {#if showStrengths}
              {#if mode === 'pixelate'}
                Grid is the side of the down-sampled cover: 1 is a single colour, 4 a 4×4 mosaic, 256
                fully sharp.
              {:else}
                Blur is the radius in pixels on the 256 px cover: ~24 is heavily obscured, 0 is sharp.
              {/if}
              {#if strengths.length === 0}
                Showing the default ramp; edit a value to set your own.
              {/if}
            {/if}
          </p>
        </div>

        <label class="switch">
          <input type="checkbox" bind:checked={local.album_art_enabled} disabled={readonly} />
          <span
            ><span class="t">Show album art</span><span class="d"
              >Guessers see an obscured cover during the round.</span
            ></span
          >
        </label>
        <label class="switch">
          <input
            type="checkbox"
            bind:checked={local.album_art_unblur}
            disabled={readonly || !local.album_art_enabled}
          />
          <span
            ><span class="t">Sharpen each bracket</span><span class="d"
              >The cover gets clearer with every bracket, using the strengths above.</span
            ></span
          >
        </label>

        <div>
          <span class="label">Hint field</span>
          {@render seg(
            'Hint field',
            [
              ['none', 'None'],
              ['artist', 'Artist'],
              ['album', 'Album'],
            ],
            local.hint_field,
            (v) => (local!.hint_field = v as HintField),
          )}
          <p class="hint">
            Wrong guesses that share this field with the right song are flagged as a hint, but still
            advance the bracket.
          </p>
        </div>
      </section>

      <section class="set-grp" aria-labelledby="g5">
        <div class="sect-h"><h2 id="g5">Access</h2></div>
        <label class="switch">
          <input type="checkbox" bind:checked={local.lock_after_lobby} disabled={readonly} />
          <span
            ><span class="t">Lock room after lobby</span><span class="d"
              >Once the game leaves the lobby, anyone joining is added as a spectator — they can watch
              but won't pick songs, guess, or score until the room returns to the lobby. Without this,
              late joiners slot into the next round of the current game.</span
            ></span
          >
        </label>
      </section>
    </div>
  </div>
{/if}

<style>
  .col {
    gap: calc(6 * var(--m));
  }
  .seg-hint {
    margin-top: calc(-1 * var(--m));
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: calc(2 * var(--m)) calc(3 * var(--m));
    align-items: start;
  }
  @media (max-width: 520px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
  .input.plain {
    text-align: left;
    padding-left: 12px;
  }
  .pv-hint {
    margin: 0 0 12px;
  }
  .pv-frame {
    display: block;
    overflow: hidden;
    border-radius: 6px;
    background: var(--ink-2);
  }
  .pv-frame img,
  .pv-frame canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .pv-frame canvas {
    image-rendering: pixelated;
  }
</style>
