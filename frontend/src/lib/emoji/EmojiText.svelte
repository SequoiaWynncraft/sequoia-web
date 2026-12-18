<script lang="ts">
  import Emoji from "./Emoji.svelte";
  import { splitEmoji } from "./catalog";

  let { text }: { text: string } = $props();

  const parts = $derived(splitEmoji(text));
</script>

<!-- Kept on one line: whitespace between the branches would render as stray spaces. -->
{#each parts as part, index (index)}{#if part.type === "text"}{part.text}{:else}<Emoji name={part.name} />{/if}{/each}
