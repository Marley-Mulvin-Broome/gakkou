import type { TokenizerAndRendererExtension, Tokens } from 'marked';

export type MathToken = Tokens.Generic & {
  raw: string;
  text: string;
  displayMode: boolean;
};

type MathRender = (tex: string, displayMode: boolean) => string;

const blockStartRe = /(?:^|\n)(?:\$\$|\\\()/;
const displayMultiRe = /^ {0,3}\$\$[ \t]*\n([\s\S]*?)\n[ \t]*\$\$[ \t]*(?=\n|$)/;
const displaySingleRe = /^ {0,3}\$\$([^\n]+?)[ \t]*\$\$[ \t]*(?=\n|$)/;
const inlineParenRe = /^\\\(([^`\n]*?)\\\)/;
const inlineDollarRe = /^\$(?!\s)((?:[^$\n]|(?<=\\)\$)*[^$\n ])\$(?!\d)/;

function makeBlockExtension(renderTeX: MathRender): TokenizerAndRendererExtension {
  return {
    name: 'mathBlock',
    level: 'block',
    start(src: string): number | void {
      const m = src.match(blockStartRe);
      if (m === null) return Infinity;
      return m.index;
    },
    tokenizer(src: string): MathToken | undefined {
      const multi = src.match(displayMultiRe);
      if (multi !== null) {
        return {
          type: 'mathBlock',
          raw: multi[0],
          text: multi[1].trim(),
          displayMode: true
        };
      }
      const single = src.match(displaySingleRe);
      if (single !== null) {
        return {
          type: 'mathBlock',
          raw: single[0],
          text: single[1].trim(),
          displayMode: true
        };
      }
      return undefined;
    },
    renderer(token: Tokens.Generic): string {
      return renderTeX(token.text, token.displayMode);
    }
  };
}

function makeInlineExtension(renderTeX: MathRender): TokenizerAndRendererExtension {
  return {
    name: 'mathInline',
    level: 'inline',
    start(src: string): number | void {
      const m = src.match(/\\\(|\$/);
      if (m === null) return Infinity;
      return m.index;
    },
    tokenizer(src: string): MathToken | undefined {
      const paren = src.match(inlineParenRe);
      if (paren !== null) {
        return {
          type: 'mathInline',
          raw: paren[0],
          text: paren[1].trim(),
          displayMode: false
        };
      }
      const dollar = src.match(inlineDollarRe);
      if (dollar !== null) {
        return {
          type: 'mathInline',
          raw: dollar[0],
          text: dollar[1].trim(),
          displayMode: false
        };
      }
      return undefined;
    },
    renderer(token: Tokens.Generic): string {
      return renderTeX(token.text, token.displayMode);
    }
  };
}

export function makeMathExtensions(renderTeX: MathRender): TokenizerAndRendererExtension[] {
  return [makeBlockExtension(renderTeX), makeInlineExtension(renderTeX)];
}