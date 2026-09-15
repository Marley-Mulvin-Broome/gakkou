<script lang="ts">
  let { pressed, ontoggle }: { pressed: boolean; ontoggle: () => void } = $props();
</script>

<button
  type="button"
  aria-pressed={pressed}
  onclick={() => ontoggle()}
  class="text-xs font-medium rounded-md border px-2.5 py-1 transition-colors {pressed
    ? 'bg-blue-600 text-white border-blue-600'
    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}"
>
  Preview
</button>