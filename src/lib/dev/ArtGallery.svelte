<script lang="ts">
  // Dev only: every pixel-art sheet (/dev/art), grouped by Game Mode and group,
  // at a chosen whole-number scale and Team colour. Click a tag to play it.
  // The sheets are built by src/lib/art/build.ts (see src/lib/art/README.md).
  import Sprite from '../art/Sprite.svelte';
  import { sheets, sheetUrl } from '../art/sheets';
  import { teamTones } from '../art/tones';
  import type { CastleColor } from '../game/castles/types';

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MAX_W = 360;
  /** The widest sprite a one-column card shows whole: the 220px column less the card's and stage's padding and border. */
  const CARD_W = 220 - 2 * 10 - 2 - 2 * 8;

  let scale = $state(3);
  let color = $state<CastleColor>('azure');
  let animate = $state(!reduced);
  let strips = $state(false);
  let query = $state('');
  /** The tag each sheet is playing ('*' for every frame), when not the default. */
  let chosen = $state<Record<string, string>>({});

  const names = Object.keys(sheets).sort();
  const sheetCount = names.reduce((n, name) => n + (sheets[name].teamed ? Object.keys(teamTones).length : 1), 0);
  const shown = $derived(names.filter((n) => n.includes(query.trim().toLowerCase())));
  /** Mode → group → names, in the order modes are listed in the README. */
  const MODES = ['brand', 'shared', 'champion', 'classic', 'peril', 'castles'];
  const grouped = $derived.by(() => {
    const out = new Map<string, Map<string, string[]>>();
    for (const name of shown) {
      const { mode = '?', group = '' } = sheets[name];
      if (!out.has(mode)) out.set(mode, new Map());
      const groups = out.get(mode)!;
      groups.set(group, [...(groups.get(group) ?? []), name]);
    }
    return [...out].sort(([a], [b]) => (MODES.indexOf(a) + 99) % 99 - (MODES.indexOf(b) + 99) % 99 || a.localeCompare(b));
  });

  /** The chosen scale, or less for a sheet that wouldn't fit the card. */
  const fit = (name: string) => Math.max(1, Math.min(scale, Math.floor(MAX_W / sheets[name].w)));
  /** The default tag: the one chosen, else the first, else nothing (a still). */
  const playing = (name: string) => chosen[name] ?? Object.keys(sheets[name].tags)[0] ?? (sheets[name].frames.length > 1 ? '*' : undefined);
</script>

<main>
  <header>
    <h1>Pixel art</h1>
    <p>{names.length} sprites, {sheetCount} sheets. Built by <code>bun src/lib/art/build.ts</code>; style in <code>src/lib/art/STYLE.md</code>.</p>
    <div class="controls">
      <label>Scale <select bind:value={scale}>{#each [1, 2, 3, 4, 5, 6, 8] as s (s)}<option value={s}>{s}×</option>{/each}</select></label>
      <label
        >Team colour <select bind:value={color}>{#each Object.entries(teamTones) as [id, t] (id)}<option value={id}>{t.name}</option>{/each}</select></label
      >
      <label><input type="checkbox" bind:checked={animate} /> Animate</label>
      <label><input type="checkbox" bind:checked={strips} /> Show whole sheet</label>
      <label>Find <input type="search" bind:value={query} placeholder="name" /></label>
    </div>
  </header>

  {#each grouped as [mode, groups] (mode)}
    <section>
      <h2>{mode}</h2>
      {#each [...groups].sort(([a], [b]) => a.localeCompare(b)) as [group, list] (group)}
        <h3>{group || '(no group)'}</h3>
        <div class="grid">
          {#each list as name (name)}
            {@const m = sheets[name]}
            {@const s = fit(name)}
            {@const tag = playing(name)}
            <article class:wide={!strips && m.w * s > CARD_W}>
              <div class="stage">
                {#if strips}
                  <span class="strip" style="width: {m.w * m.frames.length * s}px; height: {m.h * s}px; background-image: url({sheetUrl(name, color)}); background-size: 100% 100%"></span>
                {:else if animate && tag}
                  {#key `${name}-${tag}-${s}-${color}`}<Sprite {name} scale={s} {color} {tag} loop />{/key}
                {:else}
                  <Sprite {name} scale={s} {color} />
                {/if}
              </div>
              <h4>{name}</h4>
              <p class="meta">
                {m.w}×{m.h} · {m.frames.length} frame{m.frames.length === 1 ? '' : 's'}{#if s !== scale}
                  · shown {s}×{/if}{#if m.teamed}
                  · <span class="teamed">Team colours</span>{/if}
              </p>
              {#if m.frames.length > 1}
                <p class="tags">
                  {#each Object.entries(m.tags) as [t, [from, to]] (t)}
                    <button class:on={tag === t} onclick={() => (chosen[name] = t)} title="Frames {from}–{to}">{t}</button>
                  {/each}
                  <button class:on={tag === '*'} onclick={() => (chosen[name] = '*')}>all frames</button>
                </p>
              {/if}
            </article>
          {/each}
        </div>
      {/each}
    </section>
  {:else}
    <p>No sprite matches “{query}”.</p>
  {/each}
</main>

<style>
  main {
    max-width: 1400px;
    margin: 0 auto;
    padding: 24px 16px 64px;
  }
  header p {
    color: var(--muted);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: center;
    margin-top: 12px;
  }
  h2 {
    margin-top: 32px;
    text-transform: capitalize;
  }
  h3 {
    margin: 20px 0 8px;
    color: var(--muted);
    font-size: 1rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 12px;
  }
  article {
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 10px;
    min-width: 0;
  }
  /* A sprite wider than one column (up to MAX_W, which two columns always hold) spans two. */
  article.wide {
    grid-column: span 2;
  }
  .stage {
    display: grid;
    /* safe: a sheet wider than the card scrolls from its left edge instead of losing both sides. */
    place-items: safe center;
    min-height: 96px;
    overflow: auto;
    border-radius: 6px;
    /* A checker so transparent pixels show. */
    background: repeating-conic-gradient(#e9e2d8 0 25%, #f7f2ea 0 50%) 0 0 / 16px 16px;
    padding: 8px;
  }
  .strip {
    display: block;
    image-rendering: pixelated;
    flex: none;
  }
  h4 {
    margin: 8px 0 2px;
    font-size: 0.95rem;
    font-family: ui-monospace, monospace;
    word-break: break-all;
  }
  .meta {
    margin: 0;
    color: var(--muted);
    font-size: 0.85rem;
  }
  .teamed {
    color: var(--azure);
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 6px 0 0;
  }
  .tags button {
    font: inherit;
    font-size: 0.8rem;
    padding: 2px 8px;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
    background: var(--paper);
    cursor: pointer;
  }
  .tags button.on {
    background: var(--accent-wash);
    border-color: var(--accent);
  }
</style>
