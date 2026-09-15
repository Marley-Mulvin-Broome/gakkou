import 'katex/dist/katex.min.css';
import katex from 'katex';
import { marked } from 'marked';
import { makeMathExtensions } from './mathExtension';

export const katexMacros: Record<string, any> = {};

function renderTeX(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      throwOnError: false,
      displayMode,
      macros: katexMacros
    });
  } catch {
    return `<code>${tex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>`;
  }
}

let configured = false;

function ensureConfigured(): void {
  if (configured) return;
  marked.use({ extensions: makeMathExtensions(renderTeX) });
  configured = true;
}

export function renderMarkdown(md: string): string {
  ensureConfigured();
  return marked.parse(md) as string;
}