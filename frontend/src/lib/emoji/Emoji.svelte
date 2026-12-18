<script lang="ts">
  import { emojiUrl } from "./catalog";

  let { name }: { name: string } = $props();
</script>

<img class="emoji" src={emojiUrl(name)} alt={`:${name}:`} title={`:${name}:`} draggable="false" />

<style>
  .emoji {
    display: inline-block;
    width: auto;
    height: 1.3em;
    margin: 0 0.06em 0 0.14em;
    vertical-align: -0.28em;
  }
</style>
