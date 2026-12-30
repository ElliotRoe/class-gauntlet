<script lang="ts">
  // Mix and match a Castle: pick a part (left tower, keep, right tower), then
  // flick through its shape, top and flag and tap a colour. Used on a
  // student's phone and, with no student devices, on the projector.
  import { ChevronLeft, ChevronRight, Dices } from '@lucide/svelte';
  import type { CastlePatch } from '../game/castles/engine';
  import { randomParts } from '../game/castles/parts';
  import { CASTLE_COLORS, FLAG_STYLES, KEEP_SHAPES, TOP_STYLES, TOWER_SHAPES, type CastleColor, type CastleParts } from '../game/castles/types';
  import CastleArt, { castleTones, partNames } from './CastleArt.svelte';

  let {
    parts,
    takenColors = [],
    size = 180,
    random = true,
    onchange,
  }: { parts: CastleParts; takenColors?: CastleColor[]; size?: number; random?: boolean; onchange: (patch: CastlePatch) => void } = $props();

  type Slot = 'left' | 'middle' | 'right';
  let slot = $state<Slot>('middle');
  const part = $derived(parts[slot]);
  const shapes = $derived<readonly string[]>(slot === 'middle' ? KEEP_SHAPES : TOWER_SHAPES);

  function cycle<T extends string>(list: readonly T[], current: T, by: number): T {
    return list[(list.indexOf(current) + by + list.length) % list.length];
  }

  const change = (patch: Record<string, string>) => onchange({ [slot]: patch } as CastlePatch);
  const rows = $derived([
    { key: 'shape', label: 'Shape', list: shapes, value: part.shape, name: (partNames.shape as Record<string, string>)[part.shape] },
    { key: 'top', label: 'Top', list: TOP_STYLES, value: part.top, name: partNames.top[part.top] },
    { key: 'flag', label: 'Flag', list: FLAG_STYLES, value: part.flag, name: partNames.flag[part.flag] },
  ]);
</script>

<div class="builder">
  <div class="preview" class:tight={random}><CastleArt {parts} {size} /></div>
  {#if random}
    <!-- A new shape, top and flag for every part, all in the team's own colour. -->
    <button type="button" class="random" onclick={() => onchange(randomParts(parts.middle.color))}><Dices size={20} aria-hidden="true" /> Random castle</button>
  {/if}
  <div class="slots" role="tablist" aria-label="Castle part">
    {#each [['left', 'Left tower'], ['middle', 'Keep'], ['right', 'Right tower']] as [key, label] (key)}
      <button role="tab" aria-selected={slot === key} class:on={slot === key} onclick={() => (slot = key as Slot)}>{label}</button>
    {/each}
  </div>
  {#each rows as row (row.key)}
    <div class="row">
      <span class="label">{row.label}</span>
      <button class="arrow" aria-label="Previous {row.label.toLowerCase()}" onclick={() => change({ [row.key]: cycle(row.list, row.value, -1) })}><ChevronLeft size={22} /></button>
      <span class="value">{row.name}</span>
      <button class="arrow" aria-label="Next {row.label.toLowerCase()}" onclick={() => change({ [row.key]: cycle(row.list, row.value, 1) })}><ChevronRight size={22} /></button>
    </div>
  {/each}
  <div class="swatches" role="radiogroup" aria-label="{slot === 'middle' ? 'Team colour' : 'Tower colour'}">
    {#each CASTLE_COLORS as color (color)}
      {@const taken = slot === 'middle' && takenColors.includes(color)}
      <button
        class="swatch"
        role="radio"
        aria-checked={part.color === color}
        aria-label={castleTones[color].name}
        title={taken ? `${castleTones[color].name} (another team's)` : castleTones[color].name}
        disabled={taken}
        style="background: {castleTones[color].main}"
        onclick={() => change({ color })}
      ></button>
    {/each}
  </div>
  {#if slot === 'middle'}<p class="hint">The keep’s colour is your team’s colour.</p>{/if}
  {#if slot === 'right'}
    <button class="match" onclick={() => onchange({ right: { ...parts.left } })}>Copy the left tower</button>
  {/if}
</div>

<style>
  .builder {
    display: grid;
    justify-items: center;
    gap: 0.55rem;
    width: 100%;
    min-width: 0;
    color: var(--ink);
    text-align: center;
  }
  .preview {
    padding-bottom: 6%;
  }
  /* The random button follows, and spaces itself. */
  .preview.tight {
    padding-bottom: 0;
  }
  .random {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.45rem 0.9rem;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 700;
    cursor: pointer;
  }
  .random:hover {
    background: var(--paper-low);
  }
  .random:active {
    transform: translateY(1px);
  }
  .slots {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.3rem;
    max-width: 100%;
    background: var(--paper-low);
    padding: 0.25rem;
    border-radius: 999px;
  }
  .slots button {
    font: inherit;
    font-weight: 700;
    font-size: 0.9rem;
    padding: 0.35rem 0.7rem;
    white-space: nowrap;
    border-radius: 999px;
    border: 0;
    background: transparent;
    color: var(--ink-soft);
    cursor: pointer;
  }
  .slots button.on {
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-rest);
  }
  .row {
    display: grid;
    grid-template-columns: 3.2rem 2.3rem minmax(0, 1fr) 2.3rem;
    width: min(100%, 20rem);
    align-items: center;
    gap: 0.4rem;
  }
  .label {
    font-size: 0.85rem;
    color: var(--muted);
    text-align: right;
  }
  .value {
    text-align: center;
    overflow-wrap: anywhere;
    font-family: var(--serif);
    font-weight: 700;
  }
  .arrow {
    display: grid;
    place-items: center;
    width: 2.3rem;
    height: 2.3rem;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    background: var(--paper);
    color: var(--ink);
    cursor: pointer;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem;
  }
  .swatch {
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    border: 2px solid rgb(51 42 36 / 0.35);
    cursor: pointer;
  }
  .swatch[aria-checked='true'] {
    outline: 3px solid var(--ink);
    outline-offset: 2px;
  }
  .swatch:disabled {
    opacity: 0.2;
    cursor: default;
  }
  .hint {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .match {
    font: inherit;
    font-size: 0.9rem;
    border: 0;
    background: none;
    color: var(--accent-dark);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
