<script lang="ts">
  import { renderMarkdown } from '$lib/markdown/render';

  let { markdown, class: className }: { markdown: string; class?: string } = $props();

  const wrapperClass = $derived(`markdown-body max-w-none leading-relaxed ${className ?? ''}`);
</script>

<div class={wrapperClass}>
  {@html renderMarkdown(markdown)}
</div>

<style>
  .markdown-body {
    color: #334155;

    :global(h1) {
      font-size: 1.5rem;
      line-height: 2rem;
      font-weight: 700;
      margin-top: 1.5rem;
      margin-bottom: 0.75rem;
    }

    :global(h2) {
      font-size: 1.25rem;
      line-height: 1.75rem;
      font-weight: 600;
      margin-top: 1.5rem;
      margin-bottom: 0.5rem;
    }

    :global(h3) {
      font-size: 1.125rem;
      line-height: 1.75rem;
      font-weight: 600;
      margin-top: 1.25rem;
      margin-bottom: 0.5rem;
    }

    :global(p) {
      margin-top: 0.75rem;
      margin-bottom: 0.75rem;
    }

    :global(ul) {
      list-style-type: disc;
      padding-left: 1.5rem;
      margin-top: 0.75rem;
      margin-bottom: 0.75rem;
    }

    :global(ol) {
      list-style-type: decimal;
      padding-left: 1.5rem;
      margin-top: 0.75rem;
      margin-bottom: 0.75rem;
    }

    :global(li) {
      margin-top: 0.25rem;
      margin-bottom: 0.25rem;
    }

    :global(code) {
      border-radius: 0.25rem;
      background-color: #f1f5f9;
      padding-left: 0.25rem;
      padding-right: 0.25rem;
      font-size: 0.9em;
    }

    :global(pre) {
      background-color: #f1f5f9;
      border-radius: 0.5rem;
      padding: 1rem;
      overflow-x: auto;
      margin-top: 1rem;
      margin-bottom: 1rem;
    }

    :global(pre code) {
      background-color: transparent;
      padding: 0;
      font-size: inherit;
    }

    :global(table) {
      border-collapse: collapse;
      width: 100%;
      margin-top: 1rem;
      margin-bottom: 1rem;
    }

    :global(th) {
      border: 1px solid #e2e8f0;
      padding: 0.25rem 0.5rem;
    }

    :global(td) {
      border: 1px solid #e2e8f0;
      padding: 0.25rem 0.5rem;
    }

    :global(hr) {
      border-color: #e2e8f0;
      margin-top: 1.5rem;
      margin-bottom: 1.5rem;
    }

    :global(blockquote) {
      border-left: 4px solid #cbd5e1;
      padding-left: 1rem;
      font-style: italic;
      color: #475569;
      margin-top: 1rem;
      margin-bottom: 1rem;
    }

    :global(a) {
      color: #2563eb;
      text-decoration: underline;
    }

    :global(.katex-display) {
      overflow-x: auto;
      margin: 1.25rem 0;
    }

    :global(.dark) & {
      color: #e2e8f0;

      :global(code) {
        background-color: #1e293b;
        color: #e2e8f0;
      }

      :global(pre) {
        background-color: #1e293b;
        color: #e2e8f0;
      }

      :global(th),
      :global(td) {
        border-color: #334155;
      }

      :global(hr) {
        border-color: #334155;
      }

      :global(blockquote) {
        border-left-color: #475569;
        color: #cbd5e1;
      }

      :global(a) {
        color: #60a5fa;
      }
    }
  }
</style>
