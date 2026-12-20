<script lang="ts" module>
  export type RecordMode = 'guess' | 'done' | 'out' | 'picker' | 'spectate' | 'setup';
  /** idle = needle at rest (never played, clip ended, bracket changed). */
  export type DeckState = 'idle' | 'playing' | 'paused';
  export type RecordMarker = { name: string; bracket: number; state: 'guessing' | 'correct' | 'out' };
</script>

<script lang="ts">
  import { onMount, untrack } from 'svelte';

  /*
   * THE RECORD: a spinning single. Brackets are the record's tracks:
   * bracket 1 sits next to the label, the longest clip on the outer edge.
   * The tonearm drops onto the groove of the current bracket and travels
   * inward while the clip plays. viewBox: disc at (240,240) r236, tonearm
   * pivot top-right.
   */
  let {
    brackets,
    mode,
    bracket = 0,
    cover = null,
    markers = [],
    centre = '',
    centre2 = '',
    deck = 'idle',
    progress = 0,
    label = 'Guess brackets',
  }: {
    brackets: number[];
    mode: RecordMode;
    bracket?: number;
    /** Centre label image. The server already obscures it per bracket. */
    cover?: string | null;
    markers?: RecordMarker[];
    centre?: string;
    centre2?: string;
    deck?: DeckState;
    /** 0..1 progress through the current clip; drives the needle. */
    progress?: number;
    label?: string;
  } = $props();

  const uid = $props.id();

  const CX = 240;
  const R_OUT = 232;
  const R_LABEL = 100;
  const R_IN = R_LABEL + 12;
  const PIV = { x: 500, y: 24 };
  const ARM_L = 318;
  const ARM_REST = -6;

  const n = $derived(Math.max(1, brackets.length));
  const bw = $derived((R_OUT - R_IN) / n);
  const bandInner = (i: number) => R_IN + bw * i;
  const bandOuter = (i: number) => R_IN + bw * (i + 1);
  const bandMid = (i: number) => R_IN + bw * (i + 0.5);

  /** Tonearm angle (deg, clockwise) that puts the stylus at radius r. */
  function armAngle(r: number): number {
    const dist = (th: number) => {
      const t = (th * Math.PI) / 180;
      return Math.hypot(PIV.x - ARM_L * Math.sin(t) - CX, PIV.y + ARM_L * Math.cos(t) - CX);
    };
    let lo = -20;
    let hi = 60;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (dist(m) > r) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }

  const fmtSec = (s: number) => String(s).replace(/^0\./, '.');

  // Grooves: fine concentric lines inside each track; gaps between tracks stay smooth.
  const grooves = $derived.by(() => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      for (let r = bandOuter(i) - 3; r > bandInner(i) + 2; r -= 2.2) out.push(r);
    }
    return out;
  });

  type TrackState = 'used' | 'cur' | 'win' | 'lock';
  const tracks = $derived(
    brackets.map((sec, i): { sec: number; state: TrackState; mid: number } => {
      let state: TrackState;
      if (mode === 'guess') state = i < bracket ? 'used' : i === bracket ? 'cur' : 'lock';
      else if (mode === 'done') state = i < bracket ? 'used' : i === bracket ? 'win' : 'lock';
      else if (mode === 'out') state = 'used';
      else state = 'lock';
      return { sec, state, mid: bandMid(i) };
    })
  );

  // Bracket pills at 12 o'clock shrink when there are many narrow tracks.
  const pillH = $derived(Math.min(16, bw - 1.5));
  const pillFont = $derived(Math.max(7, Math.min(11, pillH * 0.7)));

  // Spread guessers round the record, away from the pills at 12 o'clock.
  const placedMarkers = $derived(
    markers.map((m, i) => {
      const ang = ((-60 + ((i + 0.5) * 300) / markers.length) * Math.PI) / 180;
      const r = bandMid(Math.max(0, Math.min(m.bracket, n - 1)));
      return { ...m, x: CX + r * Math.cos(ang), y: CX + r * Math.sin(ang) };
    })
  );

  const hasArm = $derived(mode === 'guess' || mode === 'done' || mode === 'out');

  const sheen = (a0: number, a1: number) =>
    `M${CX} ${CX} L${CX + 236 * Math.cos(a0)} ${CX + 236 * Math.sin(a0)} A236 236 0 0 1 ${CX + 236 * Math.cos(a1)} ${CX + 236 * Math.sin(a1)} Z`;

  // ---- motion: spin-up / spin-down and the tonearm ----
  let spinEl: SVGGElement | null = $state(null);
  let reduced = false;
  let spinAnim: Animation | null = null;
  let rateRaf: number | null = null;

  let armDeg = $state(ARM_REST);
  let armMs = $state(0);
  let landing = false;
  let landTimer: ReturnType<typeof setTimeout> | null = null;
  let restTimer: ReturnType<typeof setTimeout> | null = null;

  function spinRate(target: number, ms: number) {
    if (!spinEl || reduced) return;
    if (!spinAnim) {
      // 45 rpm
      spinAnim = spinEl.animate(
        [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
        { duration: 1333, iterations: Infinity }
      );
      spinAnim.playbackRate = 0;
    }
    const anim = spinAnim;
    if (rateRaf != null) cancelAnimationFrame(rateRaf);
    const from = anim.playbackRate;
    const t0 = performance.now();
    const step = (now: number) => {
      const f = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - f, 3);
      anim.playbackRate = from + (target - from) * e;
      rateRaf = f < 1 ? requestAnimationFrame(step) : null;
    };
    rateRaf = requestAnimationFrame(step);
  }

  function setArm(deg: number, ms: number) {
    armMs = reduced ? 0 : ms;
    armDeg = deg;
  }

  function trackAngle(): number {
    const b = Math.max(0, Math.min(bracket, n - 1));
    const aOut = armAngle(bandOuter(b) - 3);
    const aIn = armAngle(bandInner(b) + 3);
    const f = Math.max(0, Math.min(1, progress));
    return aOut + (aIn - aOut) * f;
  }

  onMount(() => {
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => {
      if (rateRaf != null) cancelAnimationFrame(rateRaf);
      if (landTimer) clearTimeout(landTimer);
      if (restTimer) clearTimeout(restTimer);
      spinAnim?.cancel();
      spinAnim = null;
    };
  });

  // React to deck state changes only (not to every progress tick).
  $effect(() => {
    const s = deck;
    untrack(() => {
      if (landTimer) clearTimeout(landTimer);
      if (restTimer) clearTimeout(restTimer);
      if (s === 'playing') {
        spinRate(1, 600);
        // The arm swings in and drops onto the track, then follows the clip.
        landing = true;
        const land = reduced ? 0 : 500;
        setArm(trackAngle(), land);
        landTimer = setTimeout(() => (landing = false), land);
      } else if (s === 'paused') {
        // Spin down; the needle stays where the clip stopped.
        landing = false;
        spinRate(0, 900);
      } else {
        landing = false;
        spinRate(0, 1400);
        restTimer = setTimeout(() => setArm(ARM_REST, 700), reduced ? 0 : 350);
      }
    });
  });

  // While playing, the stylus travels inward across the track with the clip.
  $effect(() => {
    progress;
    bracket;
    if (untrack(() => deck) === 'playing' && !landing) setArm(trackAngle(), 0);
  });
</script>

<svg class="disc" viewBox="-8 -8 552 496" role="img" aria-label={label}>
  <defs>
    <radialGradient id="{uid}-sh" cx={CX} cy={CX} r="236" gradientUnits="userSpaceOnUse">
      <stop offset=".42" stop-color="#fff" stop-opacity="0" />
      <stop offset=".75" stop-color="#fff" stop-opacity=".045" />
      <stop offset="1" stop-color="#fff" stop-opacity=".02" />
    </radialGradient>
    <clipPath id="{uid}-c"><circle cx={CX} cy={CX} r={R_LABEL} /></clipPath>
  </defs>
  <circle cx={CX + 6} cy={CX + 10} r="236" fill="#000" opacity=".45" />
  <g class="spin" bind:this={spinEl}>
    <circle cx={CX} cy={CX} r="236" fill="#0d0c0b" />
    <g fill="none" stroke="#fff" stroke-opacity=".05" stroke-width=".8">
      {#each grooves as r, i (i)}<circle cx={CX} cy={CX} r={r.toFixed(1)} />{/each}
    </g>
    {#if cover}
      <g clip-path="url(#{uid}-c)">
        <rect
          x={CX - R_LABEL}
          y={CX - R_LABEL}
          width={R_LABEL * 2}
          height={R_LABEL * 2}
          fill="#2a2520"
        />
        <image
          href={cover}
          x={CX - R_LABEL}
          y={CX - R_LABEL}
          width={R_LABEL * 2}
          height={R_LABEL * 2}
          preserveAspectRatio="xMidYMid slice"
        />
      </g>
    {:else}
      <circle cx={CX} cy={CX} r={R_LABEL} fill="var(--tangerine)" />
      <circle
        cx={CX}
        cy={CX}
        r={R_LABEL - 8}
        fill="none"
        stroke="var(--ink)"
        stroke-opacity=".35"
      />
      <text
        x={CX}
        y={CX - 30}
        text-anchor="middle"
        font-size="18"
        font-weight="600"
        fill="var(--ink)">{centre}</text
      >
      <text
        x={CX}
        y={CX + 40}
        text-anchor="middle"
        font-size="11"
        font-weight="600"
        letter-spacing="2"
        fill="var(--ink)">{centre2}</text
      >
    {/if}
  </g>

  <!-- track states are rotation-invariant, so they live on the static layer -->
  {#each tracks as t, i (i)}
    {#if t.state === 'cur' || t.state === 'win'}
      <circle
        cx={CX}
        cy={CX}
        r={t.mid}
        fill="none"
        stroke="var(--tangerine)"
        stroke-opacity={t.state === 'win' ? 0.55 : 0.28}
        stroke-width={Math.max(1, bw - 4)}
      />
    {:else if t.state === 'used'}
      <circle
        cx={CX}
        cy={CX}
        r={t.mid}
        fill="none"
        stroke="var(--cream)"
        stroke-opacity=".07"
        stroke-width={Math.max(1, bw - 4)}
      />
    {/if}
  {/each}

  <!-- light sheen stays fixed while the record turns, as on a real platter -->
  <path d={sheen(-2.2, -1.75)} fill="url(#{uid}-sh)" />
  <path d={sheen(0.94, 1.39)} fill="url(#{uid}-sh)" />
  <circle cx={CX} cy={CX} r={R_LABEL} fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3" />
  <circle cx={CX} cy={CX} r="6" fill="var(--ink)" stroke="var(--cream-2)" stroke-width="1.5" />

  {#each tracks as t, i (i)}
    {@const y = CX - t.mid}
    {#if t.state === 'cur' || t.state === 'win'}
      <rect
        x={CX - 19}
        y={y - (pillH + 2) / 2}
        width="38"
        height={pillH + 2}
        rx={(pillH + 2) / 2}
        fill="var(--tangerine)"
      />
      <text
        x={CX}
        y={y + 0.5}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={pillFont + 1}
        font-weight="700"
        fill="var(--ink)">{fmtSec(t.sec)} s</text
      >
    {:else}
      <rect x={CX - 15} y={y - pillH / 2} width="30" height={pillH} rx={pillH / 2} fill="var(--ink)" />
      <text
        x={CX}
        y={y + 0.5}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={pillFont}
        font-weight="600"
        fill={t.state === 'lock' ? 'var(--cream-2)' : 'var(--cream)'}
        text-decoration={t.state === 'used' ? 'line-through' : undefined}>{fmtSec(t.sec)}</text
      >
    {/if}
  {/each}

  <!-- picker view: where each guesser is -->
  {#each placedMarkers as m, i (i)}
    <g>
      <circle
        cx={m.x}
        cy={m.y}
        r="13"
        fill={m.state === 'correct'
          ? 'var(--tangerine)'
          : m.state === 'out'
            ? 'var(--rule-2)'
            : 'var(--cream)'}
        stroke="var(--ink)"
        stroke-width="3"
      />
      <text
        x={m.x}
        y={m.y + 0.5}
        text-anchor="middle"
        dominant-baseline="central"
        font-size="13"
        font-weight="700"
        fill={m.state === 'out' ? 'var(--cream)' : 'var(--ink)'}>{(m.name[0] ?? '?').toUpperCase()}</text
      >
    </g>
  {/each}

  {#if hasArm}
    <g
      class="arm"
      style="--arm:{armDeg}deg;transform-origin:{PIV.x}px {PIV.y}px;transition:{armMs
        ? `transform ${armMs}ms cubic-bezier(.33,1,.68,1)`
        : 'none'}"
    >
      <rect
        x={PIV.x - 11}
        y={PIV.y - 46}
        width="22"
        height="30"
        rx="4"
        fill="#2c2722"
        stroke="var(--rule-2)"
      />
      <line
        x1={PIV.x}
        y1={PIV.y}
        x2={PIV.x}
        y2={PIV.y + ARM_L - 40}
        stroke="var(--cream-2)"
        stroke-width="6"
        stroke-linecap="round"
      />
      <path d="M{PIV.x - 10} {PIV.y + ARM_L - 44} h20 l-4 40 h-12 z" fill="var(--cream)" />
      <line
        x1={PIV.x}
        y1={PIV.y + ARM_L - 6}
        x2={PIV.x}
        y2={PIV.y + ARM_L}
        stroke="var(--tangerine)"
        stroke-width="3"
        stroke-linecap="round"
      />
    </g>
    <circle cx={PIV.x} cy={PIV.y} r="20" fill="#2c2722" stroke="var(--rule-2)" stroke-width="1.5" />
    <circle cx={PIV.x} cy={PIV.y} r="7" fill="var(--cream-2)" />
  {/if}
</svg>
