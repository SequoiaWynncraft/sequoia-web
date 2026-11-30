<!--
  Snowfall over the homepage hero, drawn to sit in the art: soft round flakes in the
  painting's own snow colours (no glyphs, no glow), light enough that faces stay clear.

  Each depth is one element tiled with a picture of flakes. The tile is drawn once; the
  element slides down by exactly one tile and loops, and sways side to side like wind.
  Both are transform animations, so the browser runs them off the main thread: three
  moving layers, whatever the flake count.

  The flakes are drawn after hydration, so they add nothing to the first paint's HTML.
-->
<script lang="ts">
  import { onMount } from "svelte";

  interface Layer {
    name: string;
    /** Tile side in CSS pixels at the reference width; flakes repeat at this spacing. */
    tile: number;
    count: number;
    /** Flake radius range, in CSS pixels. */
    radius: [number, number];
    opacity: [number, number];
    /** Seconds to fall one tile. */
    fall: number;
    /** Seconds for one sway out and back, and how far it goes. */
    sway: number;
    swayAmount: number;
    /** Soft edge, as an SVG blur; the near flakes are out of focus. */
    blur: number;
  }

  const LAYERS: Layer[] = [
    { name: "far", tile: 360, count: 46, radius: [0.8, 1.4], opacity: [0.45, 0.75], fall: 26, sway: 9, swayAmount: 10, blur: 0.25 },
    { name: "mid", tile: 520, count: 34, radius: [1.7, 2.6], opacity: [0.7, 0.95], fall: 20, sway: 7, swayAmount: 18, blur: 0.4 },
    { name: "near", tile: 760, count: 12, radius: [3.4, 4.8], opacity: [0.8, 0.95], fall: 14, sway: 5.5, swayAmount: 28, blur: 0.9 },
  ];
  // The art's lit snow and its blue shade (sampled from winter_scene), so flakes match the ground.
  const COLOURS = ["#f0f1f5", "#e4e9f1", "#cfdbe8"];

  // A fixed seed, so the same flakes come back on every visit.
  let seed = 0x5e9_0a11;
  function next() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const between = ([min, max]: [number, number]) => min + next() * (max - min);
  const r1 = (n: number) => Math.round(n * 10) / 10;

  /** One tile of flakes as an SVG data URL. Flakes near an edge are drawn again across it, so tiles meet without a seam. */
  function tile(layer: Layer) {
    const s = layer.tile;
    const dots: string[] = [];
    for (let i = 0; i < layer.count; i++) {
      const x = next() * s;
      const y = next() * s;
      const r = r1(between(layer.radius));
      const fill = COLOURS[Math.floor(next() * COLOURS.length)];
      const opacity = r1(between(layer.opacity));
      const margin = r + layer.blur * 3;
      for (const dx of [-s, 0, s]) {
        for (const dy of [-s, 0, s]) {
          const cx = x + dx;
          const cy = y + dy;
          if (cx < -margin || cx > s + margin || cy < -margin || cy > s + margin) continue;
          dots.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r}" fill="${fill}" fill-opacity="${opacity}"/>`);
        }
      }
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">` +
      `<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${layer.blur}"/></filter>` +
      `<g filter="url(#b)">${dots.join("")}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  let tiles: string[] = $state([]);
  onMount(() => {
    tiles = LAYERS.map(tile);
  });
</script>

{#if tiles.length}
  <div class="snow" aria-hidden="true">
    {#each LAYERS as layer, i (layer.name)}
      <div
        class="layer"
        style:--tile-image={tiles[i]}
        style:--tile="{layer.tile}px"
        style:--fall="{layer.fall}s"
        style:--sway="{layer.sway}s"
        style:--sway-amount="{layer.swayAmount}px"
      ></div>
    {/each}
  </div>
{/if}

<style>
  .snow {
    position: absolute;
    inset: 0;
    z-index: 10;
    overflow: hidden;
    pointer-events: none;
    /* Bigger screens show the art bigger, so the flakes grow with it. */
    --scale: 1;
    animation: arrive 2.5s ease-out both;
    /* Flakes come out from under the top bar and settle into the snow at the bottom. */
    mask-image: linear-gradient(to bottom, transparent 0, #000 9%, #000 80%, transparent 100%);
  }

  @media (min-width: 1800px) {
    .snow {
      --scale: 1.3;
    }
  }

  @media (min-width: 2400px) {
    .snow {
      --scale: 1.7;
    }
  }

  .layer {
    --size: calc(var(--tile) * var(--scale));
    position: absolute;
    /* One tile above the top and room to sway, so the loop never shows an edge. */
    top: calc(var(--size) * -1);
    bottom: 0;
    left: calc(var(--sway-amount) * -1);
    right: calc(var(--sway-amount) * -1);
    background-image: var(--tile-image);
    background-size: var(--size) var(--size);
    will-change: transform, translate;
    /* translate falls, transform sways: two properties, so the two motions don't fight. */
    animation:
      fall var(--fall) linear infinite,
      sway var(--sway) ease-in-out infinite alternate;
  }

  @keyframes fall {
    from {
      translate: 0 0;
    }
    to {
      translate: 0 var(--size);
    }
  }

  @keyframes sway {
    from {
      transform: translateX(calc(var(--sway-amount) * -1));
    }
    to {
      transform: translateX(var(--sway-amount));
    }
  }

  @keyframes arrive {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .snow {
      display: none;
    }
  }
</style>
