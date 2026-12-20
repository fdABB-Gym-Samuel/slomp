<script lang="ts">
  import { volume } from '$lib/volume.svelte';
  import Icon from './Icon.svelte';

  const id = $props.id();
</script>

<div class="vol">
  <Icon name="vol" />
  <label class="sr" for="vol-{id}">Volume</label>
  <input
    id="vol-{id}"
    type="range"
    min="0"
    max="1"
    step="0.01"
    bind:value={volume.level}
    style="--v:{volume.level * 100}%"
  />
</div>
