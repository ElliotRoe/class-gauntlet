/**
 * Whole-pixel scales for art that has to fit a size in CSS px (STYLE.md §4).
 * The device pixel ratio is only known in the browser, so a component reads it
 * after mounting and starts from 1 (what the server renders).
 */
import { onMount } from 'svelte';

/** The device pixel ratio, rounded, once the component has mounted (1 before). Call it while a component initialises. */
export function deviceRatio() {
  const ratio = $state({ value: 1 });
  onMount(() => {
    ratio.value = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
  });
  return ratio;
}

/** The biggest scale no more than `fit` that is a whole number of device pixels, and at least `min`. */
export function snapScale(fit: number, dpr: number, min = 1) {
  return Math.max(min, Math.floor(fit * dpr) / dpr);
}
