<script lang="ts">
  // Dev only (/dev/brand): Class Gauntlet's brand art in pixels, at the sizes
  // it's really shown, on a light and a dark background. Hover or tab to a tile
  // to play its animation; turn on reduced motion to check nothing moves.
  import Brand from '#lib/components/Brand.svelte';
  import Gauntlet from '#lib/components/Gauntlet.svelte';
  import HeroArt from '#lib/components/HeroArt.svelte';
  import CastlesLogo from '#lib/components/art/CastlesLogo.svelte';
  import ChampionLogo from '#lib/components/art/ChampionLogo.svelte';
  import ClassicLogo from '#lib/components/art/ClassicLogo.svelte';
  import PerilLogo from '#lib/components/art/PerilLogo.svelte';
  import PixelTile from '#lib/components/art/PixelTile.svelte';

  const themes = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ];
  // Peril! tile options (art/brand/tile-options, draw-tile-options.mjs): one big treasure chest each.
  const chests = [
    { id: 'a', title: 'A: the hoard glowing in a dark vault, a 200 tile in the coins' },
    { id: 'b', title: 'B: an iron-bound chest on flagstones at dusk' },
    { id: 'c', title: 'C: standing on the Peril! board itself' },
  ];
  const tiles = [
    { name: 'Champion', Logo: ChampionLogo },
    { name: 'Peril!', Logo: PerilLogo },
    { name: 'Classic', Logo: ClassicLogo },
    { name: 'Castles', Logo: CastlesLogo },
  ];
</script>

<main>
  <h1>Brand art</h1>
  <p class="lede">
    Sprites in <code>src/lib/art/brand/</code>, drawn by its <code>tools/</code> scripts. Hover or tab to a tile to see its animation.
  </p>

  <section class="theme light">
    <h2>Peril! tile options: pick one</h2>
    <p>Three treasure-chest tiles at 320 px (the Games page) and 160 px (phones), beside the other live tiles. Hover or tab to a tile to play its loop. The live Peril! tile below hasn't changed yet.</p>
    {#each [320, 160] as size (size)}
      <h3>{size} px</h3>
      <div class="options">
        {#each chests as o (o.id)}
          <figure>
            <button class="tile" style="width: {size}px" aria-label="Peril! option {o.id.toUpperCase()}"><PixelTile name="peril-chest-{o.id}" label="Peril! option {o.id.toUpperCase()}" {size} /></button>
            <figcaption>{o.title}</figcaption>
          </figure>
        {/each}
      </div>
      <div class="options">
        {#each [{ name: 'Champion', Logo: ChampionLogo }, { name: 'Classic', Logo: ClassicLogo }, { name: 'Castles', Logo: CastlesLogo }] as { name, Logo } (name)}
          <figure>
            <button class="tile" style="width: {size}px" aria-label={name}><Logo {size} /></button>
            <figcaption>{name} (live)</figcaption>
          </figure>
        {/each}
      </div>
    {/each}
  </section>

  {#each themes as t (t.id)}
    <section class="theme {t.id}">
      <h2>{t.label}</h2>

      <h3>Homepage hero</h3>
      <div class="hero"><HeroArt /></div>

      <h3>Brand mark (34 px, as in the header)</h3>
      <div class="row"><Brand href={null} light={t.id === 'dark'} /></div>

      <h3>Gauntlet at its real sizes: brand 34, join 120 and 130, lobby 170</h3>
      <div class="row bottom">
        {#each [34, 120, 130, 170] as size (size)}
          <figure><Gauntlet {size} /><figcaption>{size}</figcaption></figure>
        {/each}
        <figure><Gauntlet size={144} glint /><figcaption>with glint</figcaption></figure>
      </div>

      <h3>Favicon 16, 32 and the 180 px apple-touch-icon</h3>
      <div class="row bottom">
        <figure><img src="/favicon-16.png" width="16" height="16" alt="" /><figcaption>16</figcaption></figure>
        <figure><img src="/favicon-32.png" width="32" height="32" alt="" /><figcaption>32</figcaption></figure>
        <figure><img src="/favicon-16.png" width="64" height="64" alt="" class="px" /><figcaption>16, at 4×</figcaption></figure>
        <figure><img src="/favicon-32.png" width="128" height="128" alt="" class="px" /><figcaption>32, at 4×</figcaption></figure>
        <figure><img src="/apple-touch-icon.png" width="180" height="180" alt="" class="apple" /><figcaption>180</figcaption></figure>
        <figure class="tab"><span class="chrome"><img src="/favicon-16.png" width="16" height="16" alt="" /> Class Gauntlet</span><figcaption>in a tab</figcaption></figure>
      </div>

      <h3>Game Mode tiles (320 px, as on /games)</h3>
      <div class="tiles">
        {#each tiles as { name, Logo } (name)}
          <button class="tile" style="width: 320px" aria-label={name}><Logo size={320} /></button>
        {/each}
      </div>
    </section>
  {/each}

  <section class="theme light">
    <h2>Share image (og:image, 1200×630, shown at half size)</h2>
    <img src="/og-image.png" width="600" height="315" alt="Pixel shield and gauntlet beside a scroll reading Class Gauntlet" class="share" />
  </section>
</main>

<style>
  main {
    padding: 2rem clamp(1rem, 4vw, 3rem) 4rem;
    max-width: 90rem;
    margin: 0 auto;
  }
  .lede {
    margin-bottom: 1.5rem;
  }
  .theme {
    border-radius: 16px;
    padding: 1.5rem clamp(1rem, 3vw, 2rem) 2rem;
    margin-bottom: 2rem;
  }
  .light {
    background: var(--paper);
    color: var(--ink);
    border: 1px solid var(--line);
  }
  .dark {
    background: #1e1a24;
    color: #f4ede0;
  }
  h3 {
    margin: 1.75rem 0 0.75rem;
    font-size: 1rem;
  }
  .hero {
    display: grid;
    justify-items: center;
    padding: 1rem 4rem 2rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem;
  }
  .bottom {
    align-items: flex-end;
  }
  figure {
    margin: 0;
    display: grid;
    justify-items: center;
    gap: 0.4rem;
  }
  figcaption {
    font-size: 0.8rem;
    opacity: 0.75;
  }
  .px {
    image-rendering: pixelated;
  }
  .apple {
    border-radius: 40px;
  }
  .chrome {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.9rem;
    border-radius: 8px 8px 0 0;
    background: #dee1e6;
    color: #202124;
    font: 12px system-ui, sans-serif;
  }
  .dark .chrome {
    background: #35363a;
    color: #e8eaed;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
    gap: 1rem;
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem 1.5rem;
    margin-bottom: 1.25rem;
  }
  .options figure {
    justify-items: start;
  }
  .tile {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    justify-self: start;
  }
  .share {
    max-width: 100%;
    height: auto;
  }
</style>
