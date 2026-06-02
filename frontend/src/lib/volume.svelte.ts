const VOLUME_KEY = "slomp:volume";

function clamp(v: number): number {
  return Math.min(1, Math.max(0, v));
}

// Shared playback volume (0..1) for both the guessing audio and the
// intermission preview. Kept in one place so the level a player picks carries
// across rounds, into the intermission, and across reloads (via localStorage)
// rather than resetting per audio element.
class VolumeStore {
  #level = $state(1);

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(VOLUME_KEY);
      if (saved !== null) {
        const v = parseFloat(saved);
        if (!Number.isNaN(v)) this.#level = clamp(v);
      }
    }
  }

  get level(): number {
    return this.#level;
  }

  // Assigning (incl. via `bind:value`) persists straight away so the
  // preference survives reloads without a separate effect at each call site.
  set level(v: number) {
    this.#level = clamp(v);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(VOLUME_KEY, String(this.#level));
    }
  }
}

export const volume = new VolumeStore();
