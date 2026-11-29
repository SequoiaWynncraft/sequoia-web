<!--
  Snowfall over the homepage hero.

  Based on "CSS Snowfall Effect with Sass Generator", CodePen https://codepen.io/anon/pen/YPKyMgp
  (via https://freefrontend.com/css-snow-effects/): every flake gets its own random position,
  timing and offset, and pure CSS keyframes move it. Here an {#each} block hands those values
  to each flake as CSS custom properties, and the flakes come in three depth layers that sway
  and spin as they fall.
-->
<script lang="ts">
  type Layer = "far" | "mid" | "near";

  /** How many flakes, and how they look and move, at each depth. */
  const LAYERS: Record<
    Layer,
    { count: number; size: [number, number]; fall: [number, number]; sway: [number, number]; opacity: [number, number] }
  > = {
    far: { count: 140, size: [6, 8], fall: [18, 28], sway: [6, 12], opacity: [0.55, 0.75] },
    mid: { count: 90, size: [9, 12], fall: [12, 18], sway: [12, 20], opacity: [0.75, 0.9] },
    near: { count: 30, size: [14, 18], fall: [8, 12], sway: [18, 30], opacity: [0.85, 1] },
  };
  /** Sizes above are for a hero this wide; a wider one scales them up, a narrower one keeps them. */
  const SIZE_REFERENCE_WIDTH = 1000;
  // U+FE0E asks for the text glyph, so platforms don't swap in a coloured emoji.
  const FLAKE = "\u2744\uFE0E";

  // A fixed seed, so the server render and the browser's hydration agree on every flake.
  let seed = 0x5e9_0a11;
  function next() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const between = ([min, max]: [number, number]) => min + next() * (max - min);
  const round = (n: number) => Math.round(n * 100) / 100;

  function flake(layer: Layer, index: number) {
    const spec = LAYERS[layer];
    const size = between(spec.size);
    const fall = between(spec.fall);
    const sway = between([3, 6]);
    return {
      layer,
      // Every other far and mid flake is left out on small screens.
      extra: layer !== "near" && index % 2 === 1,
      x: `${round(between([-10, 100]))}cqw`,
      drift: `${round(between([2, 10]))}cqw`,
      size: `max(${round(size)}px, ${round((size / SIZE_REFERENCE_WIDTH) * 100)}cqw)`,
      fall: `${round(fall)}s`,
      // A negative delay starts each flake part-way down, so the hero opens mid-snowfall.
      fallDelay: `${round(-between([0, fall]))}s`,
      sway: `${round(sway)}s`,
      swayDelay: `${round(-between([0, sway]))}s`,
      swayAmount: `${round(between(spec.sway))}px`,
      opacity: round(between(spec.opacity)),
      // A full turn or so over the fall, either way round.
      spin: `${round((next() < 0.5 ? -1 : 1) * between([180, 420]))}deg`,
    };
  }

  const flakes = (Object.keys(LAYERS) as Layer[]).flatMap((layer) =>
    Array.from({ length: LAYERS[layer].count }, (_, i) => flake(layer, i)),
  );
</script>

<div class="snow" aria-hidden="true">
  {#each flakes as f, i (i)}
    <span
      class="flake {f.layer}"
      class:extra={f.extra}
      style:--x={f.x}
      style:--drift={f.drift}
      style:--size={f.size}
      style:--fall={f.fall}
      style:--fall-delay={f.fallDelay}
      style:--sway={f.sway}
      style:--sway-delay={f.swayDelay}
      style:--sway-amount={f.swayAmount}
      style:--opacity={f.opacity}
      style:--spin={f.spin}
    >
      <span class="glyph">{FLAKE}</span>
    </span>
  {/each}
</div>

<style>
  .snow {
    position: absolute;
    inset: 0;
    z-index: 10;
    overflow: hidden;
    pointer-events: none;
    /* Lets flakes fall the hero's own height (cqh), which can differ from the window's. */
    container-type: size;
    /* Flakes fade in under the top edge and melt away into the snow at the bottom. */
    mask-image: linear-gradient(to bottom, transparent 0, #000 8%, #000 78%, transparent 100%);
  }

  .flake {
    position: absolute;
    top: 0;
    left: var(--x);
    font-size: var(--size);
    line-height: 1;
    animation: fall var(--fall) linear var(--fall-delay) infinite;
    will-change: transform;
  }

  .glyph {
    display: block;
    color: #fff;
    text-shadow: 0 0 0.3em rgb(255 255 255 / 0.5);
    opacity: var(--opacity);
    /* Sway moves it (transform) and spin turns it (rotate), so the two don't fight. */
    animation:
      sway var(--sway) ease-in-out var(--sway-delay) infinite alternate,
      spin var(--fall) linear var(--fall-delay) infinite;
  }

  /* Close flakes are a touch out of focus, like snow just in front of a camera. */
  .near .glyph {
    filter: blur(0.6px);
  }

  @keyframes fall {
    from {
      transform: translate3d(0, -5cqh, 0);
    }
    to {
      transform: translate3d(var(--drift), 105cqh, 0);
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

  @keyframes spin {
    from {
      rotate: 0deg;
    }
    to {
      rotate: var(--spin);
    }
  }

  @media (max-width: 640px) {
    .extra {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .snow {
      display: none;
    }
  }
</style>
