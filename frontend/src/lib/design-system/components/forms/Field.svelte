<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    label,
    hint,
    error,
    tight = false,
    element = "label",
    children,
  }: {
    label: string;
    hint?: string;
    error?: string;
    tight?: boolean;
    element?: "label" | "div";
    children: Snippet;
  } = $props();

  const descriptionId = $props.id();
  let main = $state<HTMLElement | null>(null);

  let tagged: Element | null = null;

  function withoutOwnId(el: Element): string[] {
    return (el.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .filter((id) => id !== "" && id !== descriptionId);
  }

  function setIds(el: Element, ids: string[]) {
    const value = ids.join(" ");
    if (ids.length === 0) {
      if (el.hasAttribute("aria-describedby")) el.removeAttribute("aria-describedby");
    } else if (el.getAttribute("aria-describedby") !== value) {
      el.setAttribute("aria-describedby", value);
    }
  }

  function associate() {
    const control = main?.querySelector("input, select, textarea") ?? null;
    if (tagged && tagged !== control) setIds(tagged, withoutOwnId(tagged));
    tagged = control;
    if (!control) return;
    const existing = withoutOwnId(control);
    setIds(control, error || hint ? [...existing, descriptionId] : existing);
  }

  $effect(() => {
    void error;
    void hint;
    if (!main) return;
    associate();
    const observer = new MutationObserver(associate);
    observer.observe(main, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-describedby"],
    });
    return () => observer.disconnect();
  });
</script>

<div class="field" class:field-tight={tight}>
  <svelte:element this={element} class="field-main" bind:this={main}>
    <span class="field-label">{label}</span>
    {@render children()}
  </svelte:element>
  {#if error}
    <span class="field-error" id={descriptionId} role="alert">{error}</span>
  {:else if hint}
    <span class="field-hint" id={descriptionId}>{hint}</span>
  {/if}
</div>

<style>
  .field {
    display: grid;
    gap: 6px;
    align-content: start;
  }

  .field-main {
    display: grid;
    gap: 6px;
  }

  .field-tight,
  .field-tight .field-main {
    gap: 4px;
  }

  .field-label {
    color: var(--text-muted);
    font-family: var(--font-display);
    font-size: var(--text-2xs);
    letter-spacing: var(--tracking-wider);
    text-transform: uppercase;
  }

  .field-error {
    color: var(--status-error);
    font-size: var(--text-xs);
  }

  .field-hint {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }
</style>
