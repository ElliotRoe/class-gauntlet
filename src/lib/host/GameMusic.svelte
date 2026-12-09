<script lang="ts">
  // The game's music, on the teacher's screen only (student phones never load
  // it). It reads the session four times a second, so the question loop ramps
  // up as the deadline nears, holds still while paused, and steps back down
  // when the teacher adds time. See src/lib/music/game.ts for what plays when.
  import { onDestroy, onMount } from 'svelte';
  import { host } from '../host.svelte';
  import { castlesCue, championCue, classicCue, Director, perilCue, silence, type Cue } from '../music/game';
  import { music } from '../music/player';

  const director = new Director(music);

  function cue(now: number): Cue {
    if (host.session) return championCue(host.session, now);
    if (host.classic) return classicCue(host.classic, now);
    if (host.peril) return perilCue(host.peril, now);
    if (host.castles) return castlesCue(host.castles, now);
    return silence;
  }

  const update = () => director.update(cue(Date.now()), Date.now());

  // Every change to the session…
  $effect(() => {
    void [host.session, host.classic, host.peril, host.castles];
    update();
  });
  // …and the clock running down between changes.
  let timer = 0;
  onMount(() => (timer = window.setInterval(update, 250)));
  onDestroy(() => {
    clearInterval(timer);
    director.reset(0.4);
  });

  // Browsers allow sound only after a click: the first one wakes the music.
  const unlock = () => music.unlock();
</script>

<svelte:window onpointerdown={unlock} onkeydown={unlock} />
