<script lang="ts">
  let { pressed, ontoggle }: { pressed: boolean; ontoggle: () => void } = $props();
</script>

<button
  type="button"
  aria-pressed={pressed}
  onclick={() => ontoggle()}
  class="text-xs font-medium rounded-md border px-2.5 py-1 transition-colors {pressed
    ? 'bg-blue-600 text-white border-blue-600 dark:bg-blue-600 dark:text-white dark:border-blue-500'
    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-700'}"
>
  Preview
</button>