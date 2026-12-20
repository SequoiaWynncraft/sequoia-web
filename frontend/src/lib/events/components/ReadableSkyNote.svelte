<script lang="ts">
  import Button from "#lib/design-system/components/Button.svelte";

  import { readableTheme } from "../theme";
  import type { EventTheme } from "../types";

  let { theme, apply }: { theme: EventTheme; apply: (theme: EventTheme) => void } = $props();

  const shown = $derived(readableTheme(theme));
  const changed = $derived(
    [
      { label: "Sky top", picked: theme.sky[0], drawn: shown.sky[0] },
      { label: "Sky bottom", picked: theme.sky[1], drawn: shown.sky[1] },
      { label: "Accent", picked: theme.accent, drawn: shown.accent },
      { label: "Accent 2", picked: theme.accentSecondary, drawn: shown.accentSecondary },
    ].filter((entry) => entry.picked.trim().toLowerCase() !== entry.drawn),
  );
</script>

{#if changed.length > 0}
  <div class="readable-note" role="status">
    <p class="seq-hint">
      Drawn as
      {#each changed as entry, index (entry.label)}{index > 0 ? ", " : " "}{entry.label}
        <span class="readable-swatch" style:background={entry.drawn}></span><code>{entry.drawn}</code>{/each}.
      Skies stay dark and text keeps 4.5:1 contrast (WCAG AA).
    </p>
    <Button size="sm" variant="ghost" onclick={() => apply(shown)}>Use these</Button>
  </div>
{/if}

<style>
  .readable-note {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-top: 12px;
  }

  .readable-note .seq-hint {
    flex: 1 1 240px;
    margin: 0;
  }

  .readable-swatch {
    display: inline-block;
    width: 0.8em;
    height: 0.8em;
    margin: 0 4px 0 2px;
    border: 1px solid var(--color-border-subtle);
    vertical-align: -0.05em;
  }
</style>
